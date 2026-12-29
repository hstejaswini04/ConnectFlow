import crypto from "node:crypto";

import OTP from "../models/OTP.js";
import { sendOTPEmail } from "./email.service.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const normalizeEmail = (email) =>
  email.trim().toLowerCase();

const getConfig = () => {
  const secret = process.env.OTP_SECRET;

  if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) {
    throw new Error("OTP_SECRET is missing or invalid");
  }

  const expiry = Number(
    process.env.OTP_EXPIRY_MINUTES || 10
  );

  const cooldown = Number(
    process.env.OTP_RESEND_SECONDS || 60
  );

  const maxAttempts = Number(
    process.env.OTP_MAX_ATTEMPTS || 5
  );

  if (
    !Number.isInteger(expiry) ||
    expiry <= 0 ||
    !Number.isInteger(cooldown) ||
    cooldown <= 0 ||
    !Number.isInteger(maxAttempts) ||
    maxAttempts <= 0
  ) {
    throw new Error("Invalid OTP configuration");
  }

  return {
    secret,
    expiry,
    cooldown,
    maxAttempts,
  };
};

const hashOTP = (email, purpose, otp) => {
  const { secret } = getConfig();

  return crypto
    .createHmac("sha256", secret)
    .update(`${email}:${purpose}:${otp}`)
    .digest("hex");
};

const validatePurpose = (purpose) => {
  if (
    !["verification", "password-reset"].includes(purpose)
  ) {
    throw createError("Invalid OTP purpose", 400);
  }
};

export const issueOTP = async (email, purpose) => {
  validatePurpose(purpose);

  const normalizedEmail = normalizeEmail(email);

  const {
    expiry,
    cooldown,
  } = getConfig();

  const now = new Date();

  const otp = crypto
    .randomInt(0, 1000000)
    .toString()
    .padStart(6, "0");

  const codeHash = hashOTP(
    normalizedEmail,
    purpose,
    otp
  );

  const expiresAt = new Date(
    now.getTime() + expiry * 60 * 1000
  );

  const resendAfter = new Date(
    now.getTime() + cooldown * 1000
  );

  let record;

  try {
    record = await OTP.findOneAndUpdate(
      {
        email: normalizedEmail,
        purpose,
        resendAfter: { $lte: now },
      },
      {
        $set: {
          codeHash,
          expiresAt,
          resendAfter,
          attempts: 0,
          consumedAt: null,
        },
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
      }
    );
  } catch (error) {
    if (error.code === 11000) {
      throw createError(
        "Please wait before requesting another code.",
        429
      );
    }

    throw error;
  }

  try {
    await sendOTPEmail({
      email: normalizedEmail,
      otp,
      purpose,
    });
  } catch {
    // Remove only the failed OTP, not a newer one.
    await OTP.deleteOne({
      _id: record._id,
      codeHash,
    });

    throw createError(
      "Unable to send verification email. Please try again.",
      503
    );
  }

  return {
    success: true,
    expiresInMinutes: expiry,
    resendAfterSeconds: cooldown,
  };
};

export const verifyOTP = async (
  email,
  purpose,
  otp
) => {
  validatePurpose(purpose);

  if (!/^\d{6}$/.test(String(otp))) {
    throw createError(
      "Enter a valid six-digit code.",
      400
    );
  }

  const normalizedEmail = normalizeEmail(email);

  const { maxAttempts } = getConfig();

  const now = new Date();

  const record = await OTP.findOneAndUpdate(
    {
      email: normalizedEmail,
      purpose,
      consumedAt: null,
      expiresAt: { $gt: now },
      attempts: { $lt: maxAttempts },
    },
    {
      $inc: { attempts: 1 },
    },
    {
      new: true,
    }
  ).select("+codeHash");

  if (!record) {
    throw createError(
      "Code expired, already used, or attempt limit reached. Request a new code.",
      400
    );
  }

  const submittedHash = hashOTP(
    normalizedEmail,
    purpose,
    String(otp)
  );

  const isValid = crypto.timingSafeEqual(
    Buffer.from(submittedHash, "hex"),
    Buffer.from(record.codeHash, "hex")
  );

  if (!isValid) {
    const remaining = Math.max(
      0,
      maxAttempts - record.attempts
    );

    throw createError(
      remaining > 0
        ? `Incorrect code. ${remaining} attempts remaining.`
        : "Attempt limit reached. Request a new code.",
      400
    );
  }

  const consumed = await OTP.findOneAndUpdate(
    {
      _id: record._id,
      codeHash: record.codeHash,
      consumedAt: null,
      expiresAt: { $gt: new Date() },
    },
    {
      $set: {
        consumedAt: new Date(),
      },
    },
    {
      new: true,
    }
  );

  if (!consumed) {
    throw createError(
      "Code is no longer valid.",
      400
    );
  }

  return {
    success: true,
  };
};