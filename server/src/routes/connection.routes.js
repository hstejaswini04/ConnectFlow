import express from "express";
import { rateLimit } from "express-rate-limit";

import {
  protect,
} from "../middleware/auth.middleware.js";

import {
  validate,
} from "../middleware/validate.middleware.js";

import {
  connectionTargetSchema,
  connectionRequestSchema,
} from "../validators/connection.validator.js";

import {
  sendRequest,
  acceptRequest,
  declineRequest,
  cancelRequest,
  remove,
  block,
  unblock,
  listConnections,
  listIncoming,
  listOutgoing,
  listBlocked,
} from "../controllers/connection.controller.js";

const router = express.Router();

router.use(protect);

const requestLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,

  keyGenerator: (req) =>
    String(req.user._id),

  standardHeaders: "draft-7",
  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many connection requests. Try again later.",
  },
});

router.get("/", listConnections);

router.get("/incoming", listIncoming);

router.get("/outgoing", listOutgoing);

router.get("/blocked", listBlocked);

router.post(
  "/request",
  requestLimiter,
  validate(connectionTargetSchema),
  sendRequest
);

router.post(
  "/accept",
  validate(connectionRequestSchema),
  acceptRequest
);

router.post(
  "/decline",
  validate(connectionRequestSchema),
  declineRequest
);

router.post(
  "/cancel",
  validate(connectionRequestSchema),
  cancelRequest
);

router.post(
  "/remove",
  validate(connectionTargetSchema),
  remove
);

router.post(
  "/block",
  validate(connectionTargetSchema),
  block
);

router.post(
  "/unblock",
  validate(connectionTargetSchema),
  unblock
);

export default router;