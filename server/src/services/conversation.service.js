import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";

import {
  getConnectedUserIds,
} from "./connection.service.js";

import {
  requireConversationMembership,
} from "./chatPermission.service.js";

import {
  getVisibleMessageFilter,
} from "./message.service.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// GET CURRENT MEMBER

const getMember = (conversation, userId) =>
  conversation.members.find(
    (member) =>
      String(member.userId?._id || member.userId) ===
      String(userId)
  );

// GENERATE PRIVATE KEY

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

// GET LAST VISIBLE MESSAGE

export const getLastVisibleMessage = async (
  conversation,
  userId
) => {
  return Message.findOne(
    getVisibleMessageFilter(
      conversation,
      userId
    )
  )
    .sort({
      createdAt: -1,
      _id: -1,
    })
    .select("-replyTo")
    .populate({
      path: "senderId",
      select: "name username avatar",
    });
};

// COUNT UNREAD MESSAGES

export const getUnreadCount = async (
  conversation,
  userId
) => {
  const member = getMember(
    conversation,
    userId
  );

  if (!member) return 0;

  const readAfter = new Date(
    Math.max(
      new Date(
        member.lastReadAt ||
        member.joinedAt ||
        0
      ).getTime(),

      new Date(
        member.clearedAt || 0
      ).getTime()
    )
  );

  return Message.countDocuments({
    ...getVisibleMessageFilter(
      conversation,
      userId
    ),

    senderId: {
      $ne: userId,
    },

    deletedAt: null,

    createdAt: {
      $gt: readAfter,
    },
  });
};

// CHECK WHETHER CHAT IS HIDDEN

export const isConversationHidden = (
  conversation,
  userId,
  lastVisibleMessage
) => {
  const member = getMember(
    conversation,
    userId
  );

  if (!member) return true;

  if (!member.deletedAt) {
    return false;
  }

  if (!lastVisibleMessage) {
    return true;
  }

  return (
    new Date(
      lastVisibleMessage.createdAt
    ).getTime() <=
    new Date(
      member.deletedAt
    ).getTime()
  );
};

// FORMAT CONVERSATION FOR CURRENT USER

export const formatConversation = async (
  conversation,
  userId
) => {
  const currentUserId = String(userId);

  const member = getMember(
    conversation,
    currentUserId
  );

  if (!member) {
    throw createError(
      "Conversation not found.",
      404
    );
  }

  const [
    unreadCount,
    lastVisibleMessage,
    connectedUserIds,
  ] = await Promise.all([
    getUnreadCount(
      conversation,
      currentUserId
    ),

    getLastVisibleMessage(
      conversation,
      currentUserId
    ),

    getConnectedUserIds(
      currentUserId
    ),
  ]);

  const hidden = isConversationHidden(
    conversation,
    currentUserId,
    lastVisibleMessage
  );

  const connectedIds = new Set(
    connectedUserIds.map(String)
  );

  await conversation.populate({
    path: "members.userId",
    select: "name username avatar bio lastSeen",
  });

  const formatted = conversation.toJSON();

  // Never expose another user's hidden
  // or cleared messages in chat previews.

  formatted.lastMessage =
    lastVisibleMessage
      ? lastVisibleMessage.toJSON()
      : null;

  formatted.lastMessageAt =
    lastVisibleMessage?.createdAt ||
    member.clearedAt ||
    conversation.createdAt;

  formatted.members = formatted.members.map(
    (member) => {
      if (!member.userId) return member;

      const profile = {
        ...member.userId,
      };

      const memberId = String(
        profile._id
      );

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
    const otherMember =
      formatted.members.find(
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
    hidden,
  };
};

// CLEAR CHAT FOR CURRENT USER

export const clearConversation = async (
  conversationId,
  userId
) => {
  await requireConversationMembership(
    conversationId,
    userId
  );

  const clearedAt = new Date();

  const result = await Conversation.updateOne(
    {
      _id: conversationId,
      "members.userId": userId,
    },
    {
      $max: {
        "members.$.clearedAt": clearedAt,
        "members.$.lastReadAt": clearedAt,
      },
    }
  );

  if (!result.matchedCount) {
    throw createError(
      "Conversation not found.",
      404
    );
  }

  return {
    conversationId: String(conversationId),
    clearedAt,
    unreadCount: 0,
  };
};

// DELETE CHAT FOR CURRENT USER

export const deleteConversation = async (
  conversationId,
  userId
) => {
  await requireConversationMembership(
    conversationId,
    userId
  );

  const deletedAt = new Date();

  const result = await Conversation.updateOne(
    {
      _id: conversationId,
      "members.userId": userId,
    },
    {
      $max: {
        "members.$.clearedAt": deletedAt,
        "members.$.deletedAt": deletedAt,
        "members.$.lastReadAt": deletedAt,
      },
    }
  );

  if (!result.matchedCount) {
    throw createError(
      "Conversation not found.",
      404
    );
  }

  return {
    conversationId: String(conversationId),
    deletedAt,
    unreadCount: 0,
    hidden: true,
  };
};

// REOPEN DELETED CONVERSATION

export const reopenConversation = async (
  conversationId,
  userId
) => {
  await requireConversationMembership(
    conversationId,
    userId
  );

  const conversation =
    await Conversation.findOneAndUpdate(
      {
        _id: conversationId,
        "members.userId": userId,
      },
      {
        $set: {
          "members.$.deletedAt": null,
        },
      },
      {
        new: true,
      }
    );

  if (!conversation) {
    throw createError(
      "Conversation not found.",
      404
    );
  }

  return formatConversation(
    conversation,
    userId
  );
};