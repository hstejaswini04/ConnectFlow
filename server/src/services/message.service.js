import Message from "../models/Message.js";
import Conversation from "../models/Conversation.js";

import {
  requireMessagingPermission,
  requireConversationMembership,
} from "./chatPermission.service.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const populateMessage = async (message) => {
  await message.populate([
    {
      path: "senderId",
      select: "name username avatar",
    },
    {
      path: "replyTo",
      select: "content senderId deletedAt createdAt",
      populate: {
        path: "senderId",
        select: "name username avatar",
      },
    },
  ]);

  return message;
};

const validateExistingMessage = (
  message,
  data
) => {
  const sameConversation =
    String(message.conversationId) ===
    String(data.conversationId);

  const sameContent =
    message.content === data.content;

  const sameReply =
    String(message.replyTo || "") ===
    String(data.replyTo || "");

  if (
    !sameConversation ||
    !sameContent ||
    !sameReply
  ) {
    throw createError(
      "Message ID has already been used.",
      409
    );
  }
};

// SAVE MESSAGE

export const saveMessage = async (
  userId,
  data
) => {
  const {
    conversationId,
    clientMessageId,
    content,
    replyTo,
  } = data;

  await requireMessagingPermission(
    conversationId,
    userId
  );

  const existing = await Message.findOne({
    senderId: userId,
    clientMessageId,
  });

  if (existing) {
    validateExistingMessage(existing, data);

    return {
      message: await populateMessage(existing),
      created: false,
    };
  }

  if (replyTo) {
    const originalMessage = await Message.exists({
      _id: replyTo,
      conversationId,
      deletedAt: null,
    });

    if (!originalMessage) {
      throw createError(
        "Reply message is not available.",
        400
      );
    }
  }

  let message;

  try {
    message = await Message.create({
      conversationId,
      senderId: userId,
      clientMessageId,
      content,
      type: "text",
      replyTo: replyTo || null,
      deliveredTo: [],
      readBy: [],
    });
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }

    const duplicate = await Message.findOne({
      senderId: userId,
      clientMessageId,
    });

    if (!duplicate) {
      throw error;
    }

    validateExistingMessage(duplicate, data);

    return {
      message: await populateMessage(duplicate),
      created: false,
    };
  }

  await Conversation.updateOne(
    {
      _id: conversationId,

      $or: [
        {
          lastMessage: null,
        },
        {
          lastMessageAt: {
            $lt: message.createdAt,
          },
        },
        {
          lastMessageAt: message.createdAt,
          lastMessage: {
            $lt: message._id,
          },
        },
      ],
    },
    {
      $set: {
        lastMessage: message._id,
        lastMessageAt: message.createdAt,
      },
    }
  );

  return {
    message: await populateMessage(message),
    created: true,
  };
};

// GET MESSAGE HISTORY

export const getMessageHistory = async (
  conversationId,
  userId,
  options = {}
) => {
  await requireConversationMembership(
    conversationId,
    userId
  );

  const limit = Math.min(
    Math.max(Number(options.limit) || 30, 1),
    100
  );

  const filter = {
    conversationId,
  };

  if (options.before) {
    const cursor = await Message.findOne({
      _id: options.before,
      conversationId,
    }).select("_id createdAt");

    if (!cursor) {
      throw createError(
        "Invalid message history cursor.",
        400
      );
    }

    filter.$or = [
      {
        createdAt: {
          $lt: cursor.createdAt,
        },
      },
      {
        createdAt: cursor.createdAt,
        _id: {
          $lt: cursor._id,
        },
      },
    ];
  }

  const messages = await Message.find(filter)
    .sort({
      createdAt: -1,
      _id: -1,
    })
    .limit(limit + 1)
    .populate([
      {
        path: "senderId",
        select: "name username avatar",
      },
      {
        path: "replyTo",
        select:
          "content senderId deletedAt createdAt",

        populate: {
          path: "senderId",
          select: "name username avatar",
        },
      },
    ]);

  const hasMore = messages.length > limit;

  if (hasMore) {
    messages.pop();
  }

  const nextCursor =
    hasMore && messages.length
      ? String(messages[messages.length - 1]._id)
      : null;

  return {
    messages: messages.reverse(),
    hasMore,
    nextCursor,
  };
};