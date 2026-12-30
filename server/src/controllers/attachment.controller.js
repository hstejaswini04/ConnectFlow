
import {
  createAttachment,
} from "../services/attachment.service.js";

import {
  createAttachmentDownload,
} from "../services/attachmentAccess.service.js";

import {
  cancelPendingAttachment,
} from "../services/attachmentCleanup.service.js";

const handleError = (error, res) => {
  const status = error.statusCode || 500;

  if ([403, 404].includes(status)) {
    return res.status(404).json({
      message: "Requested resource not available.",
    });
  }

  if ([400, 401, 413, 415, 429, 503].includes(status)) {
    return res.status(status).json({
      message: error.message,
    });
  }

  console.error(
    "Attachment operation failed:",
    error.name
  );

  return res.status(status === 502 ? 502 : 500).json({
    message: "Unable to complete attachment operation.",
  });
};

export const uploadAttachment = async (req, res) => {
  try {
    const category = req.body?.category || null;

    if (
      category !== null &&
      !["image", "video", "document", "audio", "voice"]
        .includes(category)
    ) {
      return res.status(400).json({
        message: "Invalid attachment category.",
      });
    }

    const attachment = await createAttachment({
      userId: String(req.user._id),
      conversationId: req.params.conversationId,
      file: req.file,
      category,
    });

    return res.status(201).json({
      message: "Attachment uploaded successfully.",
      attachment,
    });

  } catch (error) {
    return handleError(error, res);
  }
};

export const downloadAttachment = async (req, res) => {
  try {
    const download = await createAttachmentDownload({
      attachmentId: req.params.attachmentId,
      userId: String(req.user._id),
    });

    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");

    return res.status(200).json({
      download,
    });

  } catch (error) {
    return handleError(error, res);
  }
};

export const cancelAttachment = async (req, res) => {
  try {
    const result = await cancelPendingAttachment({
      attachmentId: req.params.attachmentId,
      userId: String(req.user._id),
    });

    return res.status(result.deleted ? 200 : 202).json({
      message: result.deleted
        ? "Attachment removed successfully."
        : "Attachment removal scheduled for retry.",
      ...result,
    });

  } catch (error) {
    return handleError(error, res);
  }
};
