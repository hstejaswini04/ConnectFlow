import express from "express";

import {
  createPrivateConversation,
  createGroupConversation,
  getConversations,
  getConversation,
} from "../controllers/conversation.controller.js";

import {
  protect,
} from "../middleware/auth.middleware.js";

import {
  validate,
} from "../middleware/validate.middleware.js";

import {
  createPrivateSchema,
  createGroupSchema,
} from "../validators/chat.validator.js";

const router = express.Router();

router.use(protect);

router.get("/", getConversations);

router.post(
  "/private",
  validate(createPrivateSchema),
  createPrivateConversation
);

router.post(
  "/group",
  validate(createGroupSchema),
  createGroupConversation
);

router.get(
  "/:conversationId",
  getConversation
);

export default router;