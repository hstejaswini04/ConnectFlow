
import express from "express";
import rateLimit from "express-rate-limit";

import {
  protect,
} from "../middleware/auth.middleware.js";

import {
  createPersonalInvite,
  getPersonalInvite,
  revokePersonalInvite,
} from "../controllers/invite.controller.js";

import {
  resolveInvite,
} from "../services/invite.service.js";

import {
  isBlocked,
} from "../services/connection.service.js";

const router = express.Router();

// PREVENT INVITATION RESPONSE CACHING

router.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");

  next();
});

// TRUSTED CLIENT ORIGIN

const requireInviteOrigin = (req, res, next) => {
  const allowedOrigin =
    process.env.CLIENT_URL ||
    "http://localhost:5173";

  if (req.get("Origin") !== allowedOrigin) {
    return res.status(403).json({
      success: false,
      message: "Request origin is not allowed.",
    });
  }

  next();
};

// PUBLIC PREVIEW RATE LIMIT

const publicPreviewLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,

  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many invitation previews. Please try again later.",
  },
});

// GENERATION RATE LIMIT

const generationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,

  standardHeaders: true,
  legacyHeaders: false,

  keyGenerator: (req) =>
    String(req.user._id),

  message: {
    success: false,
    message:
      "Too many invitation requests. Please try again later.",
  },
});

// AUTHENTICATED PREVIEW RATE LIMIT

const previewLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,

  standardHeaders: true,
  legacyHeaders: false,

  keyGenerator: (req) =>
    String(req.user._id),

  message: {
    success: false,
    message:
      "Too many invitation previews. Please try again later.",
  },
});

// VALIDATE INVITATION TOKEN

const validateInviteToken = (req, res, next) => {
  const token = req.body?.token;

  if (
    typeof token !== "string" ||
    !/^[a-f0-9]{64}$/.test(token)
  ) {
    return res.status(404).json({
      success: false,
      message:
        "This invitation is invalid or has expired.",
    });
  }

  next();
};

// PUBLIC INVITATION PREVIEW
// Exposes only the inviter's name and username.

const publicInvitePreview = async (
  req,
  res,
  next
) => {
  try {
    const invite = await resolveInvite(
      req.body.token
    );

    return res.status(200).json({
      success: true,

      invite: {
        owner: {
          name: invite.owner.name,
          username: invite.owner.username,
        },
      },
    });
  } catch (error) {
    if (
      error.statusCode === 404 ||
      error.statusCode === 403
    ) {
      return res.status(404).json({
        success: false,
        message:
          "This invitation is invalid or has expired.",
      });
    }

    next(error);
  }
};

// PUBLIC ROUTE
// Must appear before authentication middleware.

router.post(
  "/public-preview",
  publicPreviewLimiter,
  requireInviteOrigin,
  validateInviteToken,
  publicInvitePreview
);

// ALL ROUTES BELOW REQUIRE AUTHENTICATION

router.use(protect);

// AUTHENTICATED INVITATION PREVIEW

const checkInvitePrivacy = async (
  req,
  res,
  next
) => {
  try {
    const invite = await resolveInvite(
      req.body.token
    );

    const currentUserId =
      String(req.user._id);

    const ownerId =
      String(invite.owner.id);

    if (currentUserId === ownerId) {
      return res.status(400).json({
        success: false,
        message:
          "You cannot use your own invitation link.",
      });
    }

    const blocked = await isBlocked(
      currentUserId,
      ownerId
    );

    if (blocked) {
      return res.status(404).json({
        success: false,
        message:
          "This invitation is unavailable.",
      });
    }

    return res.status(200).json({
      success: true,
      invite,
    });
  } catch (error) {
    next(error);
  }
};

// GET PERSONAL INVITATION STATUS

router.get(
  "/",
  getPersonalInvite
);

// GENERATE PERSONAL INVITATION

router.post(
  "/",
  requireInviteOrigin,
  generationLimiter,
  createPersonalInvite
);

// AUTHENTICATED PREVIEW

router.post(
  "/preview",
  requireInviteOrigin,
  previewLimiter,
  validateInviteToken,
  checkInvitePrivacy
);

// REVOKE PERSONAL INVITATION

router.delete(
  "/",
  requireInviteOrigin,
  revokePersonalInvite
);

export default router;
