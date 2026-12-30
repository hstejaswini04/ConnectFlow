
import Attachment from "../models/Attachment.js";
import Message from "../models/Message.js";

import {
  deleteAttachmentFile,
} from "./attachmentStorage.service.js";

const CLEANUP_BATCH_SIZE = 20;
const RETRY_DELAY_MS = 60 * 1000;

const isValidId = (value) =>
  /^[a-f0-9]{24}$/i.test(String(value || ""));

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// DELETE CLOUD FILE AND DATABASE RECORD

const deleteStoredAttachment = async (attachment) => {
  try {
    await deleteAttachmentFile(
      attachment.storage
    );

    const result = await Attachment.deleteOne({
      _id: attachment._id,
      status: "deleting",
      messageId: null,
    });

    return result.deletedCount === 1;

  } catch (error) {
    console.error(
      "Attachment cleanup failed:",
      error.name
    );

    await Attachment.updateOne(
      {
        _id: attachment._id,
        status: "deleting",
        messageId: null,
      },
      {
        $set: {
          status: "failed",
          expiresAt: new Date(
            Date.now() + RETRY_DELAY_MS
          ),
        },
      }
    );

    return false;
  }
};

// CANCEL AN UNSENT UPLOAD

export const cancelPendingAttachment = async ({
  attachmentId,
  userId,
}) => {
  if (
    !isValidId(attachmentId) ||
    !isValidId(userId)
  ) {
    throw createError(
      "Invalid attachment request.",
      400
    );
  }

  const attachment =
    await Attachment.findOneAndUpdate(
      {
        _id: attachmentId,
        uploaderId: userId,
        status: "pending",
        messageId: null,
      },
      {
        $set: {
          status: "deleting",
        },
      },
      {
        new: true,
      }
    ).select("+storage.publicId");

  if (!attachment) {
    throw createError(
      "Attachment not available.",
      404
    );
  }

  const deleted =
    await deleteStoredAttachment(
      attachment
    );

  return {
    attachmentId: String(attachment._id),
    deleted,
    cleanupPending: !deleted,
  };
};

// FIND ATTACHMENTS FROM UNSENT MESSAGES

const queueUnsentAttachments = async () => {
  const candidates = await Attachment.aggregate([
    {
      $match: {
        status: "attached",
        messageId: {
          $ne: null,
        },
      },
    },
    {
      $lookup: {
        from: Message.collection.name,
        localField: "messageId",
        foreignField: "_id",
        as: "parentMessage",
      },
    },
    {
      $unwind: "$parentMessage",
    },
    {
      $match: {
        "parentMessage.deletedAt": {
          $type: "date",
        },

        $expr: {
          $eq: [
            "$conversationId",
            "$parentMessage.conversationId",
          ],
        },
      },
    },
    {
      $limit: CLEANUP_BATCH_SIZE,
    },
    {
      $project: {
        _id: 1,
        messageId: 1,
        conversationId: 1,
      },
    },
  ]);

  let queued = 0;

  for (const candidate of candidates) {
    const deletedMessage = await Message.exists({
      _id: candidate.messageId,
      conversationId: candidate.conversationId,
      deletedAt: {
        $type: "date",
      },
    });

    if (!deletedMessage) {
      continue;
    }

    const result = await Attachment.updateOne(
      {
        _id: candidate._id,
        messageId: candidate.messageId,
        conversationId: candidate.conversationId,
        status: "attached",
      },
      {
        $set: {
          status: "failed",
          messageId: null,
          expiresAt: new Date(),
        },
      }
    );

    queued += result.modifiedCount || 0;
  }

  return queued;
};

// CLEAN EXPIRED, CANCELLED AND UNSENT FILES

export const cleanupExpiredAttachments = async () => {
  const queued = await queueUnsentAttachments();

  const now = new Date();

  const candidates = await Attachment.find({
    status: {
      $in: ["pending", "failed"],
    },

    messageId: null,

    expiresAt: {
      $lte: now,
    },
  })
    .select("_id")
    .sort({ expiresAt: 1 })
    .limit(CLEANUP_BATCH_SIZE)
    .lean();

  let deleted = 0;
  let failed = 0;

  for (const candidate of candidates) {
    const attachment =
      await Attachment.findOneAndUpdate(
        {
          _id: candidate._id,

          status: {
            $in: ["pending", "failed"],
          },

          messageId: null,

          expiresAt: {
            $lte: now,
          },
        },
        {
          $set: {
            status: "deleting",
          },
        },
        {
          new: true,
        }
      ).select("+storage.publicId");

    if (!attachment) {
      continue;
    }

    const success =
      await deleteStoredAttachment(
        attachment
      );

    if (success) {
      deleted += 1;
    } else {
      failed += 1;
    }
  }

  return {
    queued,
    scanned: candidates.length,
    deleted,
    failed,
  };
};
