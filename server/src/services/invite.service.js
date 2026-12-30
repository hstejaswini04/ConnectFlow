
import crypto from "node:crypto";
import mongoose from "mongoose";

import Invite from "../models/Invite.js";
import User from "../models/User.js";

const INVITE_VALIDITY_DAYS = 30;

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const hashToken = (token) =>
  crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");

const validateUserId = (userId) => {
  if (!mongoose.isValidObjectId(userId)) {
    throw createError("Invalid user.", 400);
  }
};

const validateToken = (token) => {
  if (
    typeof token !== "string" ||
    !/^[a-f0-9]{64}$/.test(token)
  ) {
    throw createError(
      "Invalid invitation link.",
      404
    );
  }
};

// GENERATE OR REPLACE PERSONAL INVITE

export const generateInvite = async (userId) => {
  validateUserId(userId);

  const owner = await User.findOne({
    _id: userId,
    isEmailVerified: true,
  }).select("_id");

  if (!owner) {
    throw createError(
      "Verified account required.",
      403
    );
  }

  const token = crypto
    .randomBytes(32)
    .toString("hex");

  const tokenHash = hashToken(token);

  const expiresAt = new Date(
    Date.now() +
      INVITE_VALIDITY_DAYS *
        24 * 60 * 60 * 1000
  );

  try {
    await Invite.findOneAndUpdate(
      { ownerId: userId },
      {
        $set: {
          tokenHash,
          expiresAt,
          revokedAt: null,
        },
        $setOnInsert: {
          ownerId: userId,
        },
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );
  } catch (error) {
    if (error.code === 11000) {
      throw createError(
        "Another invitation was generated. Please retry.",
        409
      );
    }

    throw error;
  }

  return {
    token,
    expiresAt,
    invitePath: `/invite/${token}`,
  };
};

// GET INVITATION STATUS

export const getInviteStatus = async (userId) => {
  validateUserId(userId);

  const invite = await Invite.findOne({
    ownerId: userId,
    revokedAt: null,
    expiresAt: {
      $gt: new Date(),
    },
  }).select("expiresAt createdAt updatedAt");

  if (!invite) {
    return {
      active: false,
      expiresAt: null,
    };
  }

  return {
    active: true,
    expiresAt: invite.expiresAt,
    createdAt: invite.createdAt,
    updatedAt: invite.updatedAt,
  };
};

// VALIDATE INVITATION

export const resolveInvite = async (token) => {
  validateToken(token);

  const invite = await Invite.findOne({
    tokenHash: hashToken(token),
    revokedAt: null,
    expiresAt: {
      $gt: new Date(),
    },
  }).select("ownerId expiresAt");

  if (!invite) {
    throw createError(
      "This invitation is invalid or has expired.",
      404
    );
  }

  const owner = await User.findOne({
    _id: invite.ownerId,
    isEmailVerified: true,
  }).select("_id name username");

  if (!owner) {
    throw createError(
      "This invitation is no longer available.",
      404
    );
  }

  return {
    owner: {
      id: String(owner._id),
      name: owner.name,
      username: owner.username,
    },
    expiresAt: invite.expiresAt,
  };
};

// REVOKE PERSONAL INVITATION

export const revokeInvite = async (userId) => {
  validateUserId(userId);

  await Invite.updateOne(
    {
      ownerId: userId,
      revokedAt: null,
    },
    {
      $set: {
        revokedAt: new Date(),
      },
    }
  );

  return {
    success: true,
    active: false,
  };
};
