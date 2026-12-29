import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";

import {
  getConnectedUserIds,
} from "./connection.service.js";

export const generatePrivateKey = (
  firstId,
  secondId
) =>
  [String(firstId), String(secondId)]
    .sort()
    .join(":");

// VERIFY CONVERSATION MEMBERSHIP

export const findMemberConversation = async (
  conversationId,
  userId
) => {
  return Conversation.findOne({
    _id: conversationId,
    "members.userId": userId,
  });
};

// POPULATE CONVERSATION DETAILS

export const populateConversation = async (
  conversation
) => {
  await conversation.populate([
    {
      path: "members.userId",
      select: "name username avatar bio lastSeen",
    },
    {
      path: "lastMessage",

      populate: {
        path: "senderId",
        select: "name username avatar",
      },
    },
  ]);

  return conversation;
};

// COUNT UNREAD MESSAGES

export const getUnreadCount = async (
  conversation,
  userId
) => {
  const member = conversation.members.find(
    (item) =>
      String(item.userId?._id || item.userId) ===
      String(userId)
  );

  if (!member) return 0;

  return Message.countDocuments({
    conversationId: conversation._id,

    senderId: {
      $ne: userId,
    },

    deletedAt: null,

    createdAt: {
      $gt:
        member.lastReadAt ||
        member.joinedAt,
    },
  });
};

// FORMAT CONVERSATION FOR CURRENT USER

export const formatConversation = async (
  conversation,
  userId
) => {
  const currentUserId = String(userId);

  const unreadCount = await getUnreadCount(
    conversation,
    currentUserId
  );

  const connectedIds = new Set(
    await getConnectedUserIds(currentUserId)
  );

  await populateConversation(conversation);

  const formatted = conversation.toJSON();

  formatted.members = formatted.members.map(
    (member) => {
      if (!member.userId) return member;

      const profile = {
        ...member.userId,
      };

      const memberId = String(profile._id);

      const canViewPrivateDetails =
        memberId === currentUserId ||
        connectedIds.has(memberId);

      if (!canViewPrivateDetails) {
        delete profile.bio;
        delete profile.lastSeen;
      }

      return {
        ...member,
        userId: profile,
      };
    }
  );

  let canSendMessages = true;

  if (formatted.type === "private") {
    const otherMember = formatted.members.find(
      (member) =>
        member.userId &&
        String(member.userId._id) !==
          currentUserId
    );

    canSendMessages = Boolean(
      otherMember &&
      connectedIds.has(
        String(otherMember.userId._id)
      )
    );
  }

  return {
    ...formatted,
    unreadCount,
    canSendMessages,
  };
};