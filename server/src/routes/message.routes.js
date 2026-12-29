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

export default router;