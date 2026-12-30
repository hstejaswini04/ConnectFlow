import { updateConversationPin } from "../controllers/conversation.controller.js";
import express from "express";

import {
  createPrivateConversation,
  createGroupConversation,
  getConversations,
  getConversation,
} from "../controllers/conversation.controller.js";

import {
  clearChat,
  deleteChat,
  reopenChat,
} from "../controllers/chatActions.controller.js";

import {
  protect,
  requireTrustedOrigin,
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

router.patch(
  "/:conversationId/clear",
  requireTrustedOrigin,
  clearChat
);

router.patch(
  "/:conversationId/reopen",
  requireTrustedOrigin,
  reopenChat
);

router.delete(
  "/:conversationId",
  requireTrustedOrigin,
  deleteChat
);

router.get(
  "/:conversationId",
  getConversation
);


router.patch(
  "/:conversationId/pin",
  requireTrustedOrigin,
  updateConversationPin
);

export default router;