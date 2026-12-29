import bcrypt from "bcrypt";

import User from "../models/User.js";
import Session from "../models/Session.js";

import {
  generateAccessToken,
  generateRefreshToken,
  hashToken,
  getRefreshExpiry,
} from "../utils/tokens.js";

import {
  setRefreshCookie,
  clearRefreshCookie,
  getRefreshCookie,
} from "../utils/cookies.js";

import {
  issueOTP,
  verifyOTP,
} from "../services/otp.service.js";

import { getIO } from "../sockets/index.js";

const getSafeUser = (user) => ({
  id: user._id.toString(),
  name: user.name,
  username: user.username,
  email: user.email,
  isEmailVerified: user.isEmailVerified,
  emailVerifiedAt: user.emailVerifiedAt,
  avatar: user.avatar,
  bio: user.bio,
  preferences: user.preferences,
  lastSeen: user.lastSeen,
  createdAt: user.createdAt,
});

const hashPassword = async (password) =>
  bcrypt.hash(
    password,
    Number(process.env.BCRYPT_SALT_ROUNDS || 12)
  );

const createSession = async (user, res) => {
  if (!user.isEmailVerified) {
    const error = new Error(
      "Email verification is required."
    );

    error.statusCode = 403;
    throw error;
  }

  const refreshToken = generateRefreshToken();
  const expiresAt = getRefreshExpiry();

  const session = await Session.create({
    userId: user._id,
    refreshTokenHash: hashToken(refreshToken),
    expiresAt,
  });

  const accessToken = generateAccessToken(
    user._id,
    session._id
  );

  setRefreshCookie(
    res,
    refreshToken,
    expiresAt
  );

  return {
    accessToken,
    user: getSafeUser(user),
  };
};

const disconnectRoom = (room) => {
  try {
    getIO().in(room).disconnectSockets(true);
  } catch {
    // Socket server may not be initialized during tests.
  }
};

// REGISTER
export const register = async (req, res, next) => {
  try {
    const {
      name,
      username,
      email,
      password,
    } = req.body;

    const existing = await User.findOne({
      $or: [{ email }, { username }],
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message:
          "An account with this email or username already exists.",
      });
    }

    const passwordHash =
      await hashPassword(password);

    await User.create({
      name,
      username,
      email,
      passwordHash,
      isEmailVerified: false,
    });

    try {
      await issueOTP(email, "verification");
    } catch (error) {
      return res.status(201).json({
        success: true,
        requiresVerification: true,
        email,
        emailSent: false,
        message:
          "Account created. Unable to send the code. Please request a new code.",
      });
    }

    return res.status(201).json({
      success: true,
      requiresVerification: true,
      email,
      emailSent: true,
      message:
        "Account created. Check your email for the verification code.",
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message:
          "An account with this email or username already exists.",
      });
    }

    next(error);
  }
};

// VERIFY EMAIL
export const verifyEmail = async (
  req,
  res,
  next
) => {
  try {
    const { email, otp } = req.body;

    const user = await User.findOne({
      email,
      isEmailVerified: { $ne: true },
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message:
          "Unable to verify this account.",
      });
    }

    await verifyOTP(
      email,
      "verification",
      otp
    );

    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          isEmailVerified: true,
          emailVerifiedAt: new Date(),
        },
      }
    );

    return res.status(200).json({
      success: true,
      message:
        "Email verified successfully. You can now sign in.",
    });

  } catch (error) {
    next(error);
  }
};

// RESEND VERIFICATION CODE
export const resendVerification = async (
  req,
  res,
  next
) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({
      email,
      isEmailVerified: { $ne: true },
    });

    if (user) {
      await issueOTP(email, "verification");
    }

    return res.status(200).json({
      success: true,
      message:
        "If verification is required, a new code has been requested.",
    });

  } catch (error) {
    if (error.statusCode === 429) {
      return res.status(200).json({
        success: true,
        message:
          "If verification is required, please check your inbox or wait before requesting another code.",
      });
    }

    next(error);
  }
};

// LOGIN
export const login = async (req, res, next) => {
  try {
    const {
      identifier,
      password,
    } = req.body;

    const user = await User.findOne({
      $or: [
        { email: identifier },
        { username: identifier },
      ],
    }).select("+passwordHash");

    if (
      !user ||
      !(await user.comparePassword(password))
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid credentials.",
      });
    }

    if (!user.isEmailVerified) {
      return res.status(403).json({
        success: false,
        requiresVerification: true,
        email: user.email,
        message:
          "Please verify your email before signing in.",
      });
    }

    const session = await createSession(
      user,
      res
    );

    return res.status(200).json({
      success: true,
      message: "Signed in successfully.",
      ...session,
    });

  } catch (error) {
    next(error);
  }
};

// REFRESH SESSION
export const refresh = async (
  req,
  res,
  next
) => {
  try {
    const refreshToken = getRefreshCookie(req);

    if (!refreshToken) {
      return res.status(401).json({
        success: false,
        message: "Refresh token is missing.",
      });
    }

    const newRefreshToken =
      generateRefreshToken();

    const session = await Session.findOneAndUpdate(
      {
        refreshTokenHash: hashToken(refreshToken),
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      },
      {
        $set: {
          refreshTokenHash:
            hashToken(newRefreshToken),
        },
      },
      {
        new: true,
      }
    );

    if (!session) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired session.",
      });
    }

    const user = await User.findById(
      session.userId
    );

    if (!user || !user.isEmailVerified) {
      await Session.updateOne(
        { _id: session._id },
        {
          $set: {
            revokedAt: new Date(),
          },
        }
      );

      clearRefreshCookie(res);

      return res.status(401).json({
        success: false,
        message:
          "Account verification is required.",
      });
    }

    const accessToken = generateAccessToken(
      user._id,
      session._id
    );

    setRefreshCookie(
      res,
      newRefreshToken,
      session.expiresAt
    );

    return res.status(200).json({
      success: true,
      accessToken,
      user: getSafeUser(user),
    });

  } catch (error) {
    next(error);
  }
};

// LOGOUT
export const logout = async (
  req,
  res,
  next
) => {
  try {
    const refreshToken = getRefreshCookie(req);

    if (refreshToken) {
      const session = await Session.findOneAndUpdate(
        {
          refreshTokenHash: hashToken(refreshToken),
          revokedAt: null,
        },
        {
          $set: {
            revokedAt: new Date(),
          },
        },
        {
          new: true,
        }
      );

      if (session) {
        disconnectRoom(
          `session:${session._id}`
        );
      }
    }

    clearRefreshCookie(res);

    return res.status(200).json({
      success: true,
      message: "Signed out successfully.",
    });

  } catch (error) {
    next(error);
  }
};

// CURRENT USER
export const getMe = async (
  req,
  res,
  next
) => {
  try {
    return res.status(200).json({
      success: true,
      user: getSafeUser(req.user),
    });

  } catch (error) {
    next(error);
  }
};

// FORGOT PASSWORD
export const forgotPassword = async (
  req,
  res,
  next
) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({
      email,
      isEmailVerified: true,
    });

    if (user) {
      try {
        await issueOTP(
          email,
          "password-reset"
        );
      } catch (error) {
        console.error(
          "Password recovery email request:",
          error.statusCode || error.name
        );
      }
    }

    return res.status(200).json({
      success: true,
      message:
        "If an eligible account exists, a password reset code has been requested.",
    });

  } catch (error) {
    next(error);
  }
};

// RESET PASSWORD
export const resetPassword = async (
  req,
  res,
  next
) => {
  try {
    const {
      email,
      otp,
      newPassword,
    } = req.body;

    const user = await User.findOne({
      email,
      isEmailVerified: true,
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid or expired password reset request.",
      });
    }

    const passwordHash =
      await hashPassword(newPassword);

    await verifyOTP(
      email,
      "password-reset",
      otp
    );

    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          passwordHash,
        },
      }
    );

    await Session.updateMany(
      {
        userId: user._id,
        revokedAt: null,
      },
      {
        $set: {
          revokedAt: new Date(),
        },
      }
    );

    disconnectRoom(`user:${user._id}`);

    return res.status(200).json({
      success: true,
      message:
        "Password reset successfully. Sign in with your new password.",
    });

  } catch (error) {
    next(error);
  }
};