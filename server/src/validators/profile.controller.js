import User from "../models/User.js";

const safeProfile = (user) => ({
  id: String(user._id),
  name: user.name,
  username: user.username,
  email: user.email,
  avatar: user.avatar,
  bio: user.bio,
  preferences: user.preferences,
  isEmailVerified: user.isEmailVerified,
  emailVerifiedAt: user.emailVerifiedAt,
  lastSeen: user.lastSeen,
  createdAt: user.createdAt,
});

// GET OWN PROFILE

export const getProfile = async (
  req,
  res,
  next
) => {
  try {
    return res.status(200).json({
      success: true,
      user: safeProfile(req.user),
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE OWN PROFILE

export const updateProfile = async (
  req,
  res,
  next
) => {
  try {
    const updates = {};

    if (req.body.name !== undefined) {
      updates.name = req.body.name;
    }

    if (req.body.bio !== undefined) {
      updates.bio = req.body.bio;
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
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
      message: "Profile updated successfully.",
      user: safeProfile(user),
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE PERSONAL PREFERENCES

export const updatePreferences = async (
  req,
  res,
  next
) => {
  try {
    const updates = {};

    const allowedFields = [
      "theme",
      "accentColor",
      "notifications",
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[`preferences.${field}`] =
          req.body[field];
      }
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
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
      message: "Preferences updated successfully.",
      user: safeProfile(user),
    });
  } catch (error) {
    next(error);
  }
};