import Conversation from "../models/Conversation.js";
import User from "../models/User.js";

import {
  areConnected,
  isBlocked,
  getConnectedUserIds,
} from "./connection.service.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// PRIVATE CHAT PERMISSION

export const requirePrivateChatPermission = async (
  userId,
  targetId
) => {
  if (String(userId) === String(targetId)) {
    throw createError(
      "You cannot create a chat with yourself.",
      400
    );
  }

  const target = await User.exists({
    _id: targetId,
    isEmailVerified: true,
  });

  if (!target) {
    throw createError(
      "User not available.",
      404
    );
  }

  const connected = await areConnected(
    userId,
    targetId
  );

  if (!connected) {
    throw createError(
      "An accepted connection is required to start or continue this chat.",
      403
    );
  }

  return true;
};

// GROUP CREATION PERMISSION

export const requireGroupCreationPermission = async (
  userId,
  memberIds
) => {
  const currentUserId = String(userId);

  const uniqueIds = [
    ...new Set(memberIds.map(String)),
  ];

  if (
    uniqueIds.length !== memberIds.length ||
    uniqueIds.includes(currentUserId)
  ) {
    throw createError(
      "Invalid group members.",
      400
    );
  }

  if (
    uniqueIds.length < 2 ||
    uniqueIds.length > 49
  ) {
    throw createError(
      "Select between 2 and 49 connections.",
      400
    );
  }

  const connectedIds = new Set(
    await getConnectedUserIds(currentUserId)
  );

  const allConnected = uniqueIds.every(
    (id) => connectedIds.has(id)
  );

  if (!allConnected) {
    throw createError(
      "You can only add accepted connections to a group.",
      403
    );
  }

  const verifiedCount =
    await User.countDocuments({
      _id: { $in: uniqueIds },
      isEmailVerified: true,
    });

  if (verifiedCount !== uniqueIds.length) {
    throw createError(
      "One or more selected users are unavailable.",
      400
    );
  }

  // Prevent creating a new shared group
  // between users who have blocked each other.

  for (let i = 0; i < uniqueIds.length; i++) {
    for (
      let j = i + 1;
      j < uniqueIds.length;
      j++
    ) {
      const blocked = await isBlocked(
        uniqueIds[i],
        uniqueIds[j]
      );

      if (blocked) {
        throw createError(
          "This group cannot be created with the selected members.",
          403
        );
      }
    }
  }

  return true;
};

// CONVERSATION MEMBERSHIP

export const requireConversationMembership = async (
  conversationId,
  userId
) => {
  const conversation =
    await Conversation.findOne({
      _id: conversationId,
      "members.userId": userId,
    });

  if (!conversation) {
    throw createError(
      "Conversation not found.",
      404
    );
  }

  return conversation;
};

// MESSAGE AND TYPING PERMISSION

export const requireMessagingPermission = async (
  conversationId,
  userId
) => {
  const conversation =
    await requireConversationMembership(
      conversationId,
      userId
    );

  if (conversation.type === "private") {
    const otherMember =
      conversation.members.find(
        (member) =>
          String(member.userId) !==
          String(userId)
      );

    if (!otherMember) {
      throw createError(
        "Invalid private conversation.",
        403
      );
    }

    await requirePrivateChatPermission(
      userId,
      otherMember.userId
    );
  }

  return conversation;
};