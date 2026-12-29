import User from "../models/User.js";

import {
  processAvatar,
} from "../services/image.service.js";

const safeProfile = (user) => ({
  id: String(user._id),
  name: user.name,
  username: user.username,
  email: user.email,
  avatar: user.avatar || "",
  bio: user.bio || "",
  preferences: user.preferences,
  isEmailVerified: user.isEmailVerified,
  emailVerifiedAt: user.emailVerifiedAt,
  lastSeen: user.lastSeen,
  createdAt: user.createdAt,
});

// UPLOAD OR REPLACE PROFILE PICTURE

export const updateAvatar = async (
  req,
  res,
  next
) => {
  try {
    const processed = await processAvatar(
      req.file.buffer
    );

    const avatar = `data:image/webp;base64,${processed.buffer.toString(
      "base64"
    )}`;

    const user = await User.findByIdAndUpdate(
      req.user._id,
      {
        $set: { avatar },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Profile not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile picture updated successfully.",
      user: safeProfile(user),
    });
  } catch (error) {
    next(error);
  }
};

// REMOVE PROFILE PICTURE

export const removeAvatar = async (
  req,
  res,
  next
) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.user._id,
      {
        $set: {
          avatar: "",
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Profile not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile picture removed successfully.",
      user: safeProfile(user),
    });
  } catch (error) {
    next(error);
  }
};