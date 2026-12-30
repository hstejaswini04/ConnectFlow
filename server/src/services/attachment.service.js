
import Attachment from "../models/Attachment.js";

import {
  requireMessagingPermission,
} from "./chatPermission.service.js";

import {
  validateAttachment,
} from "./attachmentValidation.service.js";

import {
  uploadAttachmentFile,
  deleteAttachmentFile,
} from "./attachmentStorage.service.js";

const PENDING_EXPIRY_MS = 60 * 60 * 1000;

const createError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isValidId = (value) =>
  /^[a-f0-9]{24}$/i.test(String(value || ""));

export const createAttachment = async ({
  userId,
  conversationId,
  file,
  category = null,
}) => {
  if (
    !isValidId(userId) ||
    !isValidId(conversationId)
  ) {
    throw createError("Invalid attachment request.");
  }

  await requireMessagingPermission(
    conversationId,
    userId
  );

  const metadata = await validateAttachment(
    file,
    category
  );

  let uploaded = null;

  try {
    uploaded = await uploadAttachmentFile(
      file.buffer,
      metadata
    );

    // Recheck permission after the external upload.
    await requireMessagingPermission(
      conversationId,
      userId
    );

    if (metadata.category === "voice") {
      if (
        !Number.isFinite(uploaded.duration) ||
        uploaded.duration <= 0 ||
        uploaded.duration > 300
      ) {
        throw createError(
          "Voice recordings must be between 0 and 5 minutes."
        );
      }
    }

    const attachment = await Attachment.create({
      uploaderId: userId,
      conversationId,

      category: metadata.category,
      originalName: metadata.originalName,
      mimeType: metadata.mimeType,
      size: uploaded.size,

      storage: uploaded.storage,

      width: uploaded.width,
      height: uploaded.height,
      duration: uploaded.duration,

      status: "pending",

      expiresAt: new Date(
        Date.now() + PENDING_EXPIRY_MS
      ),
    });

    return attachment.toJSON();

  } catch (error) {
    if (uploaded?.storage) {
      try {
        await deleteAttachmentFile(
          uploaded.storage
        );
      } catch {
        console.error(
          "Attachment rollback cleanup failed."
        );
      }
    }

    throw error;
  }
};
