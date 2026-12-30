import {
  listMessagePins,
  updateMessagePin,
} from "../controllers/messagePin.controller.js";

import {
  requireTrustedOrigin,
} from "../middleware/auth.middleware.js";

import express from "express";

import {
  sendMessage,
  getMessages,
} from "../controllers/message.controller.js";

import {
  protect,
} from "../middleware/auth.middleware.js";

import {
  validate,
} from "../middleware/validate.middleware.js";

import {
  sendMessageSchema,
} from "../validators/chat.validator.js";

const router = express.Router();

router.use(protect);

router.post(
  "/",
  validate(sendMessageSchema),
  sendMessage
);

router.get(
  "/:conversationId",
  getMessages
);

router.get(
  "/:conversationId/pins",
  listMessagePins
);

router.patch(
  "/:conversationId/pins/:messageId",
  requireTrustedOrigin,
  updateMessagePin
);

export default router;