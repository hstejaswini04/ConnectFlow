import express from "express";

import { rateLimit } from "express-rate-limit";

import {
  register,
  verifyEmail,
  resendVerification,
} from "../controllers/registration.controller.js";

import {
  login,
  refresh,
  logout,
  getMe,
  forgotPassword,
  resetPassword,
} from "../controllers/auth.controller.js";

import {
  protect,
  requireTrustedOrigin,
} from "../middleware/auth.middleware.js";

import {
  validate,
} from "../middleware/validate.middleware.js";

import {
  registerSchema,
  loginSchema,
} from "../validators/auth.validator.js";

import {
  verifyEmailSchema,
  resendOTPSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "../validators/otp.validator.js";

const router = express.Router();

router.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,

  message: {
    success: false,
    message: "Too many requests. Please try again later.",
  },
});

const otpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,

  message: {
    success: false,
    message: "Too many email requests. Please try again later.",
  },
});

const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: "draft-7",
  legacyHeaders: false,

  message: {
    success: false,
    message: "Too many verification attempts. Please try again later.",
  },
});

// SECURE REGISTRATION

router.post(
  "/register",
  requireTrustedOrigin,
  authLimiter,
  otpRequestLimiter,
  validate(registerSchema),
  register
);

router.post(
  "/verify-email",
  requireTrustedOrigin,
  otpVerifyLimiter,
  validate(verifyEmailSchema),
  verifyEmail
);

router.post(
  "/resend-verification",
  requireTrustedOrigin,
  otpRequestLimiter,
  validate(resendOTPSchema),
  resendVerification
);

// SESSION MANAGEMENT

router.post(
  "/login",
  requireTrustedOrigin,
  authLimiter,
  validate(loginSchema),
  login
);

router.post(
  "/refresh",
  requireTrustedOrigin,
  authLimiter,
  refresh
);

router.post(
  "/logout",
  requireTrustedOrigin,
  logout
);

// PASSWORD RECOVERY

router.post(
  "/forgot-password",
  requireTrustedOrigin,
  otpRequestLimiter,
  validate(forgotPasswordSchema),
  forgotPassword
);

router.post(
  "/reset-password",
  requireTrustedOrigin,
  otpVerifyLimiter,
  validate(resetPasswordSchema),
  resetPassword
);

// CURRENT USER

router.get(
  "/me",
  protect,
  getMe
);

export default router;