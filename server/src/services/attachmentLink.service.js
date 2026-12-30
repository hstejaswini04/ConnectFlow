
import mongoose from "mongoose";
import Attachment from "../models/Attachment.js";

const MAX_ATTACHMENTS = 5;

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

export const normalizeAttachmentIds = (ids = []) => {
  if (!Array.isArray(ids)) {
    throw createError("Invalid attachments.", 400);
  }

  if (ids.length > MAX_ATTACHMENTS) {
    throw createError(
      "Maximum five attachments per message.",
      400
    );
  }

  const normalized = ids.map((id) =>
    String(id).toLowerCase()
  );

  if (
    normalized.some(
      (id) => !/^[a-f0-9]{24}$/.test(id)
    )
  ) {
    throw createError("Invalid attachment ID.", 400);
  }

  if (
    new Set(normalized).size !== normalized.length
  ) {
    throw createError(
      "Duplicate attachments are not allowed.",
      400
    );
  }

  return normalized;
};

export const linkAttachmentsToMessage = async ({
  attachmentIds,
  userId,
  conversationId,
  messageId,
  session,
}) => {
  const ids = normalizeAttachmentIds(
    attachmentIds
  );

  if (!ids.length) {
    return [];
  }

  if (!session?.inTransaction()) {
    throw createError(
      "Attachment linking requires a transaction.",
      500
    );
  }

  const filter = {
    _id: { $in: ids },
    uploaderId: userId,
    conversationId,
    status: "pending",
    messageId: null,
    expiresAt: { $gt: new Date() },
  };

  const result = await Attachment.updateMany(
    filter,
    {
      $set: {
        messageId,
        status: "attached",
        expiresAt: null,
      },
    },
    { session }
  );

  if (result.modifiedCount !== ids.length) {
    throw createError(
      "One or more attachments are unavailable.",
      409
    );
  }

  return ids.map(
    (id) => new mongoose.Types.ObjectId(id)
  );
};

export const populateMessageAttachments = async (
  messages
) => {
  await mongoose.model("Message").populate(
    messages,
    {
      path: "attachments",

      match: {
        status: "attached",
      },

      select: [
        "_id",
        "messageId",
        "conversationId",
        "category",
        "originalName",
        "mimeType",
        "size",
        "width",
        "height",
        "duration",
        "status",
      ].join(" "),
    }
  );

  for (const message of messages) {
    if (message.deletedAt) {
      message.attachments = [];
      continue;
    }

    message.attachments = (
      message.attachments || []
    ).filter(
      (attachment) =>
        attachment &&
        String(attachment.messageId) ===
          String(message._id) &&
        String(attachment.conversationId) ===
          String(message.conversationId)
    );
  }

  return messages;
};
