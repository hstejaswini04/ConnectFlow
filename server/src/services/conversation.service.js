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

const MEMBER_FIELDS =
  "name username avatar bio lastSeen";

const SENDER_FIELDS =
  "name username avatar";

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
      select: MEMBER_FIELDS,
    },
    {
      path: "lastMessage",
      populate: {
        path: "senderId",
        select: SENDER_FIELDS,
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
      select: SENDER_FIELDS,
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

// CREATE REQUEST-SCOPED PERMISSION CONTEXT

export const createConversationContext = async (
  userId
) => {
  const currentUserId = String(userId);

  const connectedUserIds =
    await getConnectedUserIds(currentUserId);

  return {
    userId: currentUserId,

    connectedIds: new Set(
      connectedUserIds.map(String)
    ),
  };
};

// FORMAT CONVERSATION FOR CURRENT USER

export const formatConversation = async (
  conversation,
  userId,
  context = null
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

  // Reuse permissions only within the
  // same authorized request.

  const validContext =
    context?.userId === currentUserId &&
    context.connectedIds instanceof Set;

  const [
    unreadCount,
    lastVisibleMessage,
    permissionContext,
  ] = await Promise.all([
    getUnreadCount(
      conversation,
      currentUserId
    ),

    getLastVisibleMessage(
      conversation,
      currentUserId
    ),

    validContext
      ? Promise.resolve(context)
      : createConversationContext(
          currentUserId
        ),
  ]);

  const hidden = isConversationHidden(
    conversation,
    currentUserId,
    lastVisibleMessage
  );

  const connectedIds =
    permissionContext.connectedIds;

  // Skip redundant population when
  // member profiles were batch-loaded.

  if (!conversation.populated("members.userId")) {
    await conversation.populate({
      path: "members.userId",
      select: MEMBER_FIELDS,
    });
  }

  const formatted = conversation.toJSON();

  // Preserve per-user message visibility.

  formatted.lastMessage =
    lastVisibleMessage
      ? lastVisibleMessage.toJSON()
      : null;

  formatted.lastMessageAt =
    lastVisibleMessage?.createdAt ||
    member.clearedAt ||
    conversation.createdAt;

  // Preserve private profile permissions.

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
    pinnedAt: member.pinnedAt || null,
    unreadCount,
    canSendMessages,
    hidden,
  };
};

// FORMAT MULTIPLE CONVERSATIONS

export const formatConversations = async (
  conversations,
  userId
) => {
  if (!conversations.length) {
    return [];
  }

  const currentUserId = String(userId);

  // Verify membership before loading profiles.

  for (const conversation of conversations) {
    if (!getMember(conversation, currentUserId)) {
      throw createError(
        "Conversation not found.",
        404
      );
    }
  }

  // Retrieve connection permissions once
  // for the entire list request.

  const context =
    await createConversationContext(
      currentUserId
    );

  const formatted = [];
  const batchSize = 10;

  for (
    let index = 0;
    index < conversations.length;
    index += batchSize
  ) {
    const batch = conversations.slice(
      index,
      index + batchSize
    );

    // Populate member profiles in batches
    // instead of querying each chat separately.

    await Conversation.populate(batch, {
      path: "members.userId",
      select: MEMBER_FIELDS,
    });

    const results = await Promise.all(
      batch.map((conversation) =>
        formatConversation(
          conversation,
          currentUserId,
          context
        )
      )
    );

    formatted.push(
      ...results.filter(
        (conversation) => !conversation.hidden
      )
    );
  }

  return formatted;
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
      $set: { "members.$.pinnedAt": null },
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

// PIN OR UNPIN CONVERSATION FOR CURRENT USER

export const setConversationPin = async (
  conversationId,
  userId,
  pinned
) => {
  const existing = await requireConversationMembership(
    conversationId,
    userId
  );

  const member = getMember(existing, userId);

  const lastVisibleMessage =
    await getLastVisibleMessage(existing, userId);

  if (
    !member ||
    isConversationHidden(existing, userId, lastVisibleMessage)
  ) {
    throw createError("Conversation not found.", 404);
  }

  const pinnedAt = pinned
    ? member.pinnedAt || new Date()
    : null;

  const conversation = await Conversation.findOneAndUpdate(
    {
      _id: conversationId,
      "members.userId": userId,
    },
    {
      $set: {
        "members.$.pinnedAt": pinnedAt,
      },
    },
    {
      new: true,
      runValidators: true,
      timestamps: false,
    }
  );

  if (!conversation) {
    throw createError("Conversation not found.", 404);
  }

  return formatConversation(conversation, userId);
};