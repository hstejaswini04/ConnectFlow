
import mongoose from "mongoose";

import Attachment from "../models/Attachment.js";

import {
  cleanupExpiredAttachments,
} from "../services/attachmentCleanup.service.js";

import {
  isCloudinaryConfigured,
} from "../config/cloudinary.js";

const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
const STALE_DELETION_MS = 30 * 60 * 1000;

let cleanupTimer = null;
let cleanupRunning = false;

const recoverInterruptedDeletions = async () => {
  const now = new Date();

  const staleBefore = new Date(
    Date.now() - STALE_DELETION_MS
  );

  const result = await Attachment.updateMany(
    {
      status: "deleting",
      messageId: null,
      updatedAt: {
        $lte: staleBefore,
      },
    },
    {
      $set: {
        status: "failed",
        expiresAt: now,
      },
    }
  );

  return result.modifiedCount || 0;
};

export const runAttachmentCleanup = async () => {
  if (cleanupRunning) {
    return;
  }

  if (mongoose.connection.readyState !== 1) {
    return;
  }

  if (!isCloudinaryConfigured) {
    return;
  }

  cleanupRunning = true;

  try {
    const recovered =
      await recoverInterruptedDeletions();

    const result =
      await cleanupExpiredAttachments();

    if (
      recovered > 0 ||
      result.scanned > 0
    ) {
      console.info("Attachment cleanup:", {
        recovered,
        scanned: result.scanned,
        deleted: result.deleted,
        failed: result.failed,
      });
    }

    return {
      recovered,
      ...result,
    };

  } catch (error) {
    console.error(
      "Attachment cleanup worker failed:",
      error.name
    );

  } finally {
    cleanupRunning = false;
  }
};

export const startAttachmentCleanupWorker = () => {
  if (cleanupTimer) {
    return;
  }

  if (!isCloudinaryConfigured) {
    console.warn(
      "Attachment cleanup disabled: storage not configured."
    );

    return;
  }

  cleanupTimer = setInterval(() => {
    void runAttachmentCleanup();
  }, CLEANUP_INTERVAL_MS);

  cleanupTimer.unref?.();

  void runAttachmentCleanup();

  console.info(
    "Attachment cleanup worker started."
  );
};

export const stopAttachmentCleanupWorker = () => {
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = null;
  }
};
