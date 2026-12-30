
import Attachment from "../models/Attachment.js";
import Message from "../models/Message.js";

import {
  requireMessagingPermission,
} from "./chatPermission.service.js";

import {
  getVisibleMessageFilter,
} from "./message.service.js";

import {
  requireCloudinary,
} from "../config/cloudinary.js";

const DOWNLOAD_EXPIRY_SECONDS = 60;

const isValidId = (value) =>
  /^[a-f0-9]{24}$/i.test(String(value || ""));

const notFound = () => {
  const error = new Error(
    "Attachment not available."
  );

  error.statusCode = 404;

  return error;
};

// VERIFY ATTACHMENT ACCESS

export const requireAttachmentAccess = async ({
  attachmentId,
  userId,
}) => {
  if (
    !isValidId(attachmentId) ||
    !isValidId(userId)
  ) {
    throw notFound();
  }

  const attachment = await Attachment.findOne({
    _id: attachmentId,

    status: {
      $in: ["pending", "attached"],
    },
  }).select("+storage.publicId");

  if (!attachment) {
    throw notFound();
  }

  const conversationId = String(
    attachment.conversationId
  );

  let conversation;

  try {
    conversation =
      await requireMessagingPermission(
        conversationId,
        String(userId)
      );

  } catch (error) {
    if (
      [403, 404].includes(error.statusCode)
    ) {
      throw notFound();
    }

    throw error;
  }

  // Pending uploads are private to the uploader.

  if (attachment.status === "pending") {
    const isOwner =
      String(attachment.uploaderId) ===
      String(userId);

    const expired =
      !attachment.expiresAt ||
      attachment.expiresAt.getTime() <=
        Date.now();

    if (
      !isOwner ||
      expired ||
      attachment.messageId
    ) {
      throw notFound();
    }
  }

  // Attached files require a visible parent message.

  if (attachment.status === "attached") {
    if (!attachment.messageId) {
      throw notFound();
    }

    const visibleFilter =
      getVisibleMessageFilter(
        conversation,
        String(userId)
      );

    const message = await Message.exists({
      ...visibleFilter,

      _id: attachment.messageId,

      conversationId,

      senderId: attachment.uploaderId,

      attachments: attachment._id,

      deletedAt: null,
    });

    if (!message) {
      throw notFound();
    }
  }

  if (
    !attachment.storage?.publicId ||
    attachment.storage.deliveryType !==
      "authenticated"
  ) {
    throw notFound();
  }

  return attachment;
};

// CREATE TEMPORARY PRIVATE DOWNLOAD URL

export const createAttachmentDownload = async ({
  attachmentId,
  userId,
}) => {
  const attachment =
    await requireAttachmentAccess({
      attachmentId,
      userId,
    });

  const cloudinary = requireCloudinary();

  const storage = attachment.storage;

  const expiresAt =
    Math.floor(Date.now() / 1000) +
    DOWNLOAD_EXPIRY_SECONDS;

  const url =
    cloudinary.utils.private_download_url(
      storage.publicId,

      storage.resourceType === "raw"
        ? null
        : storage.format,

      {
        resource_type: storage.resourceType,
        type: "authenticated",
        expires_at: expiresAt,
        attachment: true,
      }
    );

  return {
    attachmentId: String(attachment._id),
    filename: attachment.originalName,
    mimeType: attachment.mimeType,
    size: attachment.size,
    url,

    expiresAt: new Date(
      expiresAt * 1000
    ).toISOString(),
  };
};
