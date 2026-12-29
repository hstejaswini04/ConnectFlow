import User from "../models/User.js";

import {
  exactUsernameSchema,
} from "../validators/connection.validator.js";

import {
  objectIdSchema,
} from "../validators/chat.validator.js";

import {
  findConnection,
  areConnected,
  getConnectedUserIds,
} from "../services/connection.service.js";

const safeProfile = (user) => ({
  _id: user._id,
  name: user.name,
  username: user.username,
  avatar: user.avatar,
});

export const searchUsers = async (
  req,
  res,
  next
) => {
  try {
    const result = exactUsernameSchema.safeParse({
      username: req.query.username ?? req.query.q,
    });

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: "Enter an exact valid username.",
      });
    }

    const currentUserId = String(req.user._id);

    const user = await User.findOne({
      username: result.data.username,
      isEmailVerified: true,
      _id: { $ne: currentUserId },
    }).select("name username avatar");

    if (!user) {
      return res.json({
        success: true,
        users: [],
      });
    }

    const connection = await findConnection(
      currentUserId,
      user._id
    );

    if (
      connection?.status === "blocked" ||
      connection?.blockedBy?.length > 0
    ) {
      return res.json({
        success: true,
        users: [],
      });
    }

    let connectionStatus = "none";

    if (connection?.status === "accepted") {
      connectionStatus = "accepted";
    }

    if (connection?.status === "pending") {
      connectionStatus =
        String(connection.requester) === currentUserId
          ? "outgoing"
          : "incoming";
    }

    return res.json({
      success: true,

      users: [
        {
          ...safeProfile(user),
          connectionStatus,

          connectionId:
            connectionStatus !== "none"
              ? connection._id
              : null,
        },
      ],
    });
  } catch (error) {
    next(error);
  }
};

// RETURN ACCEPTED CONNECTIONS ONLY

export const discoverUsers = async (
  req,
  res,
  next
) => {
  try {
    const connectedIds =
      await getConnectedUserIds(req.user._id);

    const users = await User.find({
      _id: { $in: connectedIds },
      isEmailVerified: true,
    })
      .select("name username avatar")
      .sort({ name: 1 })
      .limit(100);

    return res.json({
      success: true,
      users: users.map(safeProfile),
    });
  } catch (error) {
    next(error);
  }
};

// PROTECTED USER PROFILE

export const getUserProfile = async (
  req,
  res,
  next
) => {
  try {
    const result = objectIdSchema.safeParse(
      req.params.userId
    );

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    const targetId = result.data;

    const currentUserId = String(req.user._id);

    const allowed =
      targetId === currentUserId ||
      await areConnected(currentUserId, targetId);

    if (!allowed) {
      return res.status(404).json({
        success: false,
        message: "Profile not available.",
      });
    }

    const user = await User.findOne({
      _id: targetId,
      isEmailVerified: true,
    }).select("name username avatar bio lastSeen");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Profile not available.",
      });
    }

    return res.json({
      success: true,

      user: {
        ...safeProfile(user),
        bio: user.bio,
        lastSeen: user.lastSeen,
      },
    });
  } catch (error) {
    next(error);
  }
};