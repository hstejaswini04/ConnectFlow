
import express from "express";
import { rateLimit } from "express-rate-limit";

import {
  protect,
} from "../middleware/auth.middleware.js";

import {
  attachmentUpload,
} from "../middleware/attachmentUpload.middleware.js";

import {
  uploadAttachment,
  downloadAttachment,
  cancelAttachment,
} from "../controllers/attachment.controller.js";

import {
  requireMessagingPermission,
} from "../services/chatPermission.service.js";

const router = express.Router();

router.use(protect);

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,

  keyGenerator: (req) => String(req.user._id),

  message: {
    message: "Too many uploads. Please try again later.",
  },
});

const downloadLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,

  keyGenerator: (req) => String(req.user._id),

  message: {
    message: "Too many download requests.",
  },
});

const cancelLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,

  keyGenerator: (req) => String(req.user._id),

  message: {
    message: "Too many cancellation requests.",
  },
});

const authorizeUpload = async (req, res, next) => {
  const conversationId = req.params.conversationId;

  if (!/^[a-f0-9]{24}$/i.test(conversationId)) {
    return res.status(400).json({
      message: "Invalid conversation ID.",
    });
  }

  try {
    await requireMessagingPermission(
      conversationId,
      String(req.user._id)
    );

    next();

  } catch (error) {
    if ([403, 404].includes(error.statusCode)) {
      return res.status(404).json({
        message: "Conversation not available.",
      });
    }

    return next(error);
  }
};

router.post(
  "/:conversationId",
  uploadLimiter,
  authorizeUpload,
  attachmentUpload,
  uploadAttachment
);

router.get(
  "/:attachmentId/download",
  downloadLimiter,
  downloadAttachment
);

router.delete(
  "/:attachmentId",
  cancelLimiter,
  cancelAttachment
);

export default router;
