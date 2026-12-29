import express from "express";
import { rateLimit } from "express-rate-limit";

import {
  protect,
} from "../middleware/auth.middleware.js";

import {
  searchUsers,
  discoverUsers,
  getUserProfile,
} from "../controllers/user.controller.js";

const router = express.Router();

router.use(protect);

const searchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,

  keyGenerator: (req) =>
    String(req.user._id),

  standardHeaders: "draft-7",
  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many username searches. Try again later.",
  },
});

router.get(
  "/search",
  searchLimiter,
  searchUsers
);

router.get(
  "/discover",
  discoverUsers
);

router.get(
  "/:userId",
  getUserProfile
);

export default router;