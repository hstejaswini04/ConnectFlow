import { Router } from "express";
import rateLimit from "express-rate-limit";

import {
  protect,
  requireTrustedOrigin,
} from "../middleware/auth.middleware.js";

import {
  validate,
} from "../middleware/validate.middleware.js";

import {
  uploadAvatar,
} from "../middleware/upload.middleware.js";

import {
  getProfile,
  updateProfile,
  updatePreferences,
} from "../controllers/profile.controller.js";

import {
  updateAvatar,
  removeAvatar,
} from "../controllers/avatar.controller.js";

import {
  updateProfileSchema,
  updatePreferencesSchema,
} from "../validators/profile.validator.js";

const router = Router();

// PROFILE UPDATE RATE LIMIT

const profileUpdateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,

  keyGenerator: (req) =>
    String(req.user._id),

  message: {
    success: false,
    message:
      "Too many profile updates. Please try again later.",
  },
});

// IMAGE UPLOAD RATE LIMIT

const avatarUpdateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,

  keyGenerator: (req) =>
    String(req.user._id),

  message: {
    success: false,
    message:
      "Too many profile picture updates. Please try again later.",
  },
});

// ALL PROFILE ROUTES REQUIRE AUTHENTICATION

router.use(protect);

// GET OWN PROFILE

router.get("/", getProfile);

// UPDATE PROFILE

router.patch(
  "/",
  requireTrustedOrigin,
  profileUpdateLimiter,
  validate(updateProfileSchema),
  updateProfile
);

// UPDATE PREFERENCES

router.patch(
  "/preferences",
  requireTrustedOrigin,
  profileUpdateLimiter,
  validate(updatePreferencesSchema),
  updatePreferences
);

// UPLOAD OR REPLACE AVATAR

router.post(
  "/avatar",
  requireTrustedOrigin,
  avatarUpdateLimiter,
  uploadAvatar,
  updateAvatar
);

// REMOVE AVATAR

router.delete(
  "/avatar",
  requireTrustedOrigin,
  avatarUpdateLimiter,
  removeAvatar
);

export default router;