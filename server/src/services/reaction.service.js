
import Message from "../models/Message.js";

import MessageReaction, {
  ALLOWED_REACTIONS,
} from "../models/MessageReaction.js";

import {
  requireMessagingPermission,
} from "./chatPermission.service.js";

const isValidId = (value) =>
  typeof value === "string" &&
  /^[a-f0-9]{24}$/i.test(value);

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// VERIFY MESSAGE ACCESS

const requireReactableMessage = async (
  messageId,
  userId
) => {
  if (
    !isValidId(messageId) ||
    !isValidId(userId)
  ) {
    throw createError("Invalid message ID.", 400);
  }

  const message = await Message.findOne({
    _id: messageId,
    deletedAt: null,
    hiddenFor: { $ne: userId },
  });

  if (!message) {
    throw createError("Message not found.", 404);
  }

  const conversation =
    await requireMessagingPermission(
      String(message.conversationId),
      userId
    );

  const member = conversation.members.find(
    (item) =>
      String(item.userId) === userId
  );

  if (!member) {
    throw createError("Message not found.", 404);
  }

  const cutoff = Math.max(
    member.clearedAt
      ? new Date(member.clearedAt).getTime()
      : 0,

    member.deletedAt
      ? new Date(member.deletedAt).getTime()
      : 0
  );

  if (
    new Date(message.createdAt).getTime() <= cutoff
  ) {
    throw createError("Message not found.", 404);
  }

  return message;
};

// ADD OR CHANGE REACTION

export const setReaction = async ({
  messageId,
  userId,
  emoji,
}) => {
  if (!ALLOWED_REACTIONS.includes(emoji)) {
    throw createError(
      "Unsupported reaction.",
      400
    );
  }

  const message = await requireReactableMessage(
    messageId,
    userId
  );

  const filter = {
    messageId: message._id,
    userId,
  };

  try {
    await MessageReaction.findOneAndUpdate(
      filter,
      {
        $set: { emoji },
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }

    await MessageReaction.updateOne(
      filter,
      {
        $set: { emoji },
      },
      {
        runValidators: true,
      }
    );
  }

  return {
    messageId: String(message._id),
    conversationId: String(
      message.conversationId
    ),
    userId,
    emoji,
  };
};

// REMOVE OWN REACTION

export const removeReaction = async ({
  messageId,
  userId,
}) => {
  const message = await requireReactableMessage(
    messageId,
    userId
  );

  await MessageReaction.deleteOne({
    messageId: message._id,
    userId,
  });

  return {
    messageId: String(message._id),
    conversationId: String(
      message.conversationId
    ),
    userId,
    emoji: null,
  };
};

// GET REACTIONS FOR AN AUTHORIZED MESSAGE

export const getMessageReactions = async ({
  messageId,
  userId,
}) => {
  const message = await requireReactableMessage(
    messageId,
    userId
  );

  const reactions = await MessageReaction.find({
    messageId: message._id,
  })
    .select("userId emoji")
    .lean();

  return reactions.map((reaction) => ({
    userId: String(reaction.userId),
    emoji: reaction.emoji,
  }));
};
