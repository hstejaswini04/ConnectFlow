import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address")
  .max(254);

const otpSchema = z
  .string()
  .trim()
  .regex(
    /^\d{6}$/,
    "Enter a valid six-digit verification code"
  );

const challengeIdSchema = z
  .string()
  .regex(
    /^[a-f0-9]{64}$/,
    "Invalid registration challenge"
  );

const passwordSchema = z
  .string()
  .min(8, "Password must contain at least 8 characters")
  .regex(/[A-Z]/, "Include at least one uppercase letter")
  .regex(/[a-z]/, "Include at least one lowercase letter")
  .regex(/[0-9]/, "Include at least one number")
  .refine(
    (password) =>
      Buffer.byteLength(password, "utf8") <= 72,
    "Password cannot exceed 72 bytes"
  );

export const verifyEmailSchema = z
  .object({
    challengeId: challengeIdSchema,
    otp: otpSchema,
  })
  .strict();

export const resendOTPSchema = z
  .object({
    challengeId: challengeIdSchema,
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    email: emailSchema,
    otp: otpSchema,
    newPassword: passwordSchema,
  })
  .strict();