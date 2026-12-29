import crypto from "node:crypto";
import bcrypt from "bcrypt";
import mongoose from "mongoose";

import User from "../models/User.js";
import PendingRegistration from "../models/PendingRegistration.js";

import { sendOTPEmail } from "./email.service.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getConfig = () => {
  const secret = process.env.OTP_SECRET;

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
    !secret ||
    !/^[a-f0-9]{64}$/i.test(secret)
  ) {
    throw new Error("Invalid OTP secret");
  }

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

const generateOTP = () =>
  crypto
    .randomInt(0, 1000000)
    .toString()
    .padStart(6, "0");

const generateChallengeId = () =>
  crypto.randomBytes(32).toString("hex");

const hashOTP = (challengeId, email, otp) => {
  const { secret } = getConfig();

  return crypto
    .createHmac("sha256", secret)
    .update(
      `registration:${challengeId}:${email}:${otp}`
    )
    .digest("hex");
};

// START REGISTRATION

export const startRegistration = async ({
  name,
  username,
  email,
  password,
}) => {
  const { expiry, cooldown } = getConfig();

  const normalizedEmail =
    email.trim().toLowerCase();

  const normalizedUsername =
    username.trim().toLowerCase();

  const existing = await User.findOne({
    $or: [
      { email: normalizedEmail },
      { username: normalizedUsername },
    ],
  });

  if (existing) {
    throw createError(
      "An account with this email or username already exists.",
      409
    );
  }

  const passwordHash = await bcrypt.hash(
    password,
    Number(process.env.BCRYPT_SALT_ROUNDS || 12)
  );

  const challengeId = generateChallengeId();
  const otp = generateOTP();

  const now = Date.now();

  const otpHash = hashOTP(
    challengeId,
    normalizedEmail,
    otp
  );

  const pending = await PendingRegistration.create({
    challengeId,
    name: name.trim(),
    username: normalizedUsername,
    email: normalizedEmail,
    passwordHash,
    otpHash,

    attempts: 0,

    otpExpiresAt: new Date(
      now + expiry * 60 * 1000
    ),

    resendAfter: new Date(
      now + cooldown * 1000
    ),

    expiresAt: new Date(
      now + 30 * 60 * 1000
    ),
  });

  let emailSent = true;

  try {
    await sendOTPEmail({
      email: normalizedEmail,
      otp,
      purpose: "verification",
    });
  } catch (error) {
    emailSent = false;

    console.error(
      "Registration email failed:",
      error.code || error.name
    );

    await PendingRegistration.updateOne(
      {
        _id: pending._id,
        otpHash,
      },
      {
        $set: {
          resendAfter: new Date(),
          otpExpiresAt: new Date(),
        },
      }
    );
  }

  return {
    challengeId,
    email: normalizedEmail,
    emailSent,
    requiresVerification: true,
    expiresInMinutes: expiry,
    resendAfterSeconds: emailSent ? cooldown : 0,
  };
};

// RESEND REGISTRATION OTP

export const resendRegistrationOTP = async (
  challengeId
) => {
  const { expiry, cooldown } = getConfig();

  const now = new Date();

  const pending = await PendingRegistration.findOne({
    challengeId,
    consumedAt: null,
    expiresAt: { $gt: now },
  });

  if (!pending) {
    throw createError(
      "Registration expired. Please register again.",
      400
    );
  }

  const otp = generateOTP();

  const otpHash = hashOTP(
    challengeId,
    pending.email,
    otp
  );

  const updated =
    await PendingRegistration.findOneAndUpdate(
      {
        _id: pending._id,
        consumedAt: null,
        expiresAt: { $gt: now },
        resendAfter: { $lte: now },
      },
      {
        $set: {
          otpHash,

          attempts: 0,

          otpExpiresAt: new Date(
            now.getTime() + expiry * 60 * 1000
          ),

          resendAfter: new Date(
            now.getTime() + cooldown * 1000
          ),
        },
      },
      {
        new: true,
      }
    );

  if (!updated) {
    throw createError(
      "Please wait before requesting another code.",
      429
    );
  }

  try {
    await sendOTPEmail({
      email: updated.email,
      otp,
      purpose: "verification",
    });
  } catch (error) {
    console.error(
      "Registration resend failed:",
      error.code || error.name
    );

    await PendingRegistration.updateOne(
      {
        _id: updated._id,
        otpHash,
        consumedAt: null,
      },
      {
        $set: {
          resendAfter: new Date(),
          otpExpiresAt: new Date(),
        },
      }
    );

    throw createError(
      "Unable to send verification email. Try again.",
      503
    );
  }

  return {
    success: true,
    expiresInMinutes: expiry,
    resendAfterSeconds: cooldown,
  };
};

// VERIFY REGISTRATION OTP

export const completeRegistration = async (
  challengeId,
  otp
) => {
  const { maxAttempts } = getConfig();

  if (!/^\d{6}$/.test(String(otp))) {
    throw createError(
      "Enter a valid six-digit code.",
      400
    );
  }

  const pending =
    await PendingRegistration.findOneAndUpdate(
      {
        challengeId,
        consumedAt: null,
        expiresAt: { $gt: new Date() },
        otpExpiresAt: { $gt: new Date() },
        attempts: { $lt: maxAttempts },
      },
      {
        $inc: {
          attempts: 1,
        },
      },
      {
        new: true,
      }
    ).select("+otpHash");

  if (!pending) {
    throw createError(
      "Code expired or attempt limit reached. Request a new code.",
      400
    );
  }

  const submittedHash = hashOTP(
    challengeId,
    pending.email,
    String(otp)
  );

  const isValid = crypto.timingSafeEqual(
    Buffer.from(submittedHash, "hex"),
    Buffer.from(pending.otpHash, "hex")
  );

  if (!isValid) {
    const remaining = Math.max(
      0,
      maxAttempts - pending.attempts
    );

    throw createError(
      remaining > 0
        ? `Incorrect code. ${remaining} attempts remaining.`
        : "Attempt limit reached. Request a new code.",
      400
    );
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const now = new Date();

      const claimed =
        await PendingRegistration.findOneAndUpdate(
          {
            _id: pending._id,
            challengeId,
            otpHash: pending.otpHash,
            consumedAt: null,
            expiresAt: { $gt: now },
            otpExpiresAt: { $gt: now },
          },
          {
            $set: {
              consumedAt: now,
            },
          },
          {
            new: true,
            session,
          }
        ).select("+passwordHash");

      if (!claimed) {
        throw createError(
          "This verification code is no longer valid.",
          400
        );
      }

      const existing = await User.findOne({
        $or: [
          { email: claimed.email },
          { username: claimed.username },
        ],
      }).session(session);

      if (existing) {
        throw createError(
          "Email or username is already registered.",
          409
        );
      }

      await User.create(
        [
          {
            name: claimed.name,
            username: claimed.username,
            email: claimed.email,
            passwordHash: claimed.passwordHash,
            isEmailVerified: true,
            emailVerifiedAt: now,
          },
        ],
        { session }
      );

      await PendingRegistration.deleteOne(
        {
          _id: claimed._id,
        },
        { session }
      );
    });

    return {
      success: true,
      message:
        "Email verified successfully. You can now sign in.",
    };
  } catch (error) {
    if (error.code === 11000) {
      throw createError(
        "Email or username is already registered.",
        409
      );
    }

    throw error;
  } finally {
    await session.endSession();
  }
};