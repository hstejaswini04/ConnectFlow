import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";

import {
  requireConversationMembership,
  requireMessagingPermission,
} from "./chatPermission.service.js";

const MAX_PINS = 5;

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const validateId = (id) => {
  if (!/^[a-f0-9]{24}$/i.test(String(id))) {
    throw createError("Invalid identifier.", 400);
  }
};

const getVisibleFilter = (conversation, userId) => {
  const member = conversation.members.find(
    (item) => String(item.userId) === String(userId)
  );

  if (!member) {
    throw createError("Conversation not found.", 404);
  }

  const cutoff = Math.max(
    member.clearedAt
      ? new Date(member.clearedAt).getTime()
      : 0,
    member.deletedAt
      ? new Date(member.deletedAt).getTime()
      : 0
  );

  return {
    conversationId: conversation._id,
    deletedAt: null,
    hiddenFor: { $ne: userId },
    ...(cutoff
      ? { createdAt: { $gt: new Date(cutoff) } }
      : {}),
  };
};

const reconcilePins = async (conversation) => {
  const pins = conversation.pinnedMessages || [];

  if (!pins.length) return;

  const ids = pins.map((pin) => pin.messageId);

  const existing = await Message.find({
    _id: { $in: ids },
    conversationId: conversation._id,
    deletedAt: null,
  }).select("_id").lean();

  const validIds = new Set(
    existing.map((message) => String(message._id))
  );

  const staleIds = ids.filter(
    (id) => !validIds.has(String(id))
  );

  if (!staleIds.length) return;

  await Conversation.updateOne(
    { _id: conversation._id },
    {
      $pull: {
        pinnedMessages: {
          messageId: { $in: staleIds },
        },
      },
    },
    { timestamps: false }
  );
};

export const getPinnedMessages = async (
  conversationId,
  userId
) => {
  validateId(conversationId);

  const conversation =
    await requireConversationMembership(
      conversationId,
      userId
    );

  const pins = conversation.pinnedMessages || [];

  if (!pins.length) {
    return [];
  }

  const messages = await Message.find({
    ...getVisibleFilter(conversation, userId),
    _id: {
      $in: pins.map((pin) => pin.messageId),
    },
  })
    .select(
      "_id content type senderId createdAt editedAt"
    )
    .populate("senderId", "name username")
    .lean();

  const messageMap = new Map(
    messages.map((message) => [
      String(message._id),
      message,
    ])
  );

  return pins
    .filter((pin) =>
      messageMap.has(String(pin.messageId))
    )
    .map((pin) => ({
      messageId: String(pin.messageId),
      pinnedAt: pin.pinnedAt,
      pinnedBy: String(pin.pinnedBy),
      message: messageMap.get(String(pin.messageId)),
    }))
    .sort(
      (a, b) =>
        new Date(b.pinnedAt) - new Date(a.pinnedAt)
    );
};

export const setMessagePin = async (
  conversationId,
  messageId,
  userId,
  pinned
) => {
  validateId(conversationId);
  validateId(messageId);

  if (typeof pinned !== "boolean") {
    throw createError(
      "A boolean pinned value is required.",
      400
    );
  }

  const conversation =
    await requireMessagingPermission(
      conversationId,
      userId
    );

  const message = await Message.exists({
    ...getVisibleFilter(conversation, userId),
    _id: messageId,
  });

  if (!message) {
    throw createError("Message not available.", 404);
  }

  const membershipFilter = {
    _id: conversationId,
    "members.userId": userId,
  };

  if (!pinned) {
    await Conversation.updateOne(
      membershipFilter,
      {
        $pull: {
          pinnedMessages: { messageId },
        },
      },
      { timestamps: false }
    );

    return getPinnedMessages(
      conversationId,
      userId
    );
  }

  await reconcilePins(conversation);

  const result = await Conversation.updateOne(
    {
      ...membershipFilter,

      "pinnedMessages.messageId": {
        $ne: messageId,
      },

      $expr: {
        $lt: [
          {
            $size: {
              $ifNull: ["$pinnedMessages", []],
            },
          },
          MAX_PINS,
        ],
      },
    },
    {
      $push: {
        pinnedMessages: {
          messageId,
          pinnedBy: userId,
          pinnedAt: new Date(),
        },
      },
    },
    {
      runValidators: true,
      timestamps: false,
    }
  );

  if (!result.modifiedCount) {
    const latest = await Conversation.findOne(
      membershipFilter
    );

    if (!latest) {
      throw createError(
        "Conversation not found.",
        404
      );
    }

    const alreadyPinned =
      (latest.pinnedMessages || []).some(
        (pin) =>
          String(pin.messageId) ===
          String(messageId)
      );

    if (!alreadyPinned) {
      throw createError(
        "Maximum five pinned messages allowed. Unpin one first.",
        409
      );
    }
  }

  return getPinnedMessages(
    conversationId,
    userId
  );
};