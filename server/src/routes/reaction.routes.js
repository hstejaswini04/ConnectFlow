
import express from "express";
import { rateLimit } from "express-rate-limit";

import {
  protect,
} from "../middleware/auth.middleware.js";

import {
  updateMessageReaction,
  deleteMessageReaction,
  listMessageReactions,
} from "../controllers/reaction.controller.js";

const router = express.Router();

// AUTHENTICATION

router.use(protect);

// RATE LIMITING

const reactionLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,

  standardHeaders: "draft-7",
  legacyHeaders: false,

  keyGenerator: (req) =>
    String(req.user._id),

  message: {
    success: false,
    message: "Too many reactions. Please wait.",
  },
});

router.use(reactionLimiter);

// VALIDATE MESSAGE ID

router.param(
  "messageId",
  (req, res, next, value) => {
    if (!/^[a-f0-9]{24}$/i.test(value)) {
      return res.status(400).json({
        success: false,
        message: "Invalid message ID.",
      });
    }

    next();
  }
);

// ADD OR UPDATE

router.put(
  "/:messageId",
  updateMessageReaction
);

// REMOVE

router.delete(
  "/:messageId",
  deleteMessageReaction
);

// RETRIEVE

router.get(
  "/:messageId",
  listMessageReactions
);

export default router;
