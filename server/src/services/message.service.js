
import mongoose from "mongoose";

import Message from "../models/Message.js";
import Conversation from "../models/Conversation.js";
import MessageReaction from "../models/MessageReaction.js";

import {
  requireMessagingPermission,
  requireConversationMembership,
} from "./chatPermission.service.js";

import {
  normalizeAttachmentIds,
  linkAttachmentsToMessage,
  populateMessageAttachments,
} from "./attachmentLink.service.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// CURRENT MEMBER

const getMember = (conversation, userId) => {
  return conversation.members.find(
    (member) =>
      String(member.userId?._id || member.userId) ===
      String(userId)
  );
};

// MESSAGE VISIBILITY

export const getVisibleMessageFilter = (
  conversation,
  userId
) => {
  const member = getMember(conversation, userId);

  if (!member) {
    throw createError("Conversation not found.", 404);
  }

  const filter = {
    conversationId: conversation._id,
    hiddenFor: {
      $ne: userId,
    },
  };

  const cutoff = Math.max(
    member.clearedAt
      ? new Date(member.clearedAt).getTime()
      : 0,

    member.deletedAt
      ? new Date(member.deletedAt).getTime()
      : 0
  );

  if (cutoff > 0) {
    filter.createdAt = {
      $gt: new Date(cutoff),
    };
  }

  return filter;
};

// LOAD MESSAGE REACTIONS

const attachMessageReactions = async (messages) => {
  const messageIds = messages
    .filter((message) => !message.deletedAt)
    .map((message) => message._id);

  const reactionsByMessage = new Map();

  if (messageIds.length > 0) {
    const reactions = await MessageReaction.find({
      messageId: {
        $in: messageIds,
      },
    })
      .select("messageId userId emoji -_id")
      .lean();

    for (const reaction of reactions) {
      const messageId = String(reaction.messageId);

      if (!reactionsByMessage.has(messageId)) {
        reactionsByMessage.set(messageId, []);
      }

      reactionsByMessage.get(messageId).push({
        userId: String(reaction.userId),
        emoji: reaction.emoji,
      });
    }
  }

  return messages.map((message) => ({
    ...message.toJSON(),

    reactions: message.deletedAt
      ? []
      : reactionsByMessage.get(
          String(message._id)
        ) || [],
  }));
};

// POPULATE MESSAGE

const populateMessage = async (message) => {
  await message.populate([
    {
      path: "senderId",
      select: "name username avatar",
    },
    {
      path: "replyTo",
      select: "senderId deletedAt createdAt type",
      populate: {
        path: "senderId",
        select: "name username avatar",
      },
    },
  ]);

  await populateMessageAttachments([message]);

  return message;
};

// DUPLICATE MESSAGE PROTECTION

const validateExistingMessage = (message, data) => {
  const sameConversation =
    String(message.conversationId) ===
    String(data.conversationId);

  const sameContent =
    message.content === data.content;

  const sameReply =
    String(message.replyTo || "") ===
    String(data.replyTo || "");

  const existingIds = (
    message.attachments || []
  ).map((id) => String(id._id || id));

  const incomingIds = normalizeAttachmentIds(
    data.attachmentIds || []
  );

  const sameAttachments =
    existingIds.length === incomingIds.length &&
    existingIds.every(
      (id, index) => id === incomingIds[index]
    );

  if (
    !sameConversation ||
    !sameContent ||
    !sameReply ||
    !sameAttachments ||
    message.deletedAt
  ) {
    throw createError(
      "Message ID has already been used.",
      409
    );
  }
};

const existingMessageResult = async (
  message,
  data,
  conversation,
  userId
) => {
  validateExistingMessage(message, data);

  const visible = await Message.exists({
    ...getVisibleMessageFilter(conversation, userId),
    _id: message._id,
  });

  if (!visible) {
    throw createError(
      "Message is no longer available.",
      409
    );
  }

  return {
    message: await populateMessage(message),
    created: false,
  };
};

// UPDATE CONVERSATION PREVIEW

const updateLastMessage = async (
  message,
  session = null
) => {
  const options = session ? { session } : {};

  await Conversation.updateOne(
    {
      _id: message.conversationId,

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
    },
    options
  );
};

// SAVE TEXT OR MEDIA MESSAGE

export const saveMessage = async (userId, data) => {
  const {
    conversationId,
    clientMessageId,
    replyTo,
  } = data;

  const content =
    typeof data.content === "string"
      ? data.content.trim()
      : "";

  const attachmentIds = normalizeAttachmentIds(
    data.attachmentIds || []
  );

  if (
    content.length > 4000 ||
    (!content && !attachmentIds.length)
  ) {
    throw createError(
      "Invalid message content.",
      400
    );
  }

  const normalizedData = {
    ...data,
    content,
    attachmentIds,
  };

  const conversation =
    await requireMessagingPermission(
      conversationId,
      userId
    );

  const existing = await Message.findOne({
    senderId: userId,
    clientMessageId,
  });

  if (existing) {
    return existingMessageResult(
      existing,
      normalizedData,
      conversation,
      userId
    );
  }

  if (replyTo) {
    const originalMessage = await Message.exists({
      ...getVisibleMessageFilter(
        conversation,
        userId
      ),
      _id: replyTo,
      deletedAt: null,
    });

    if (!originalMessage) {
      throw createError(
        "Reply message is not available.",
        400
      );
    }
  }

  const messageData = {
    conversationId,
    senderId: userId,
    clientMessageId,
    content,

    type: attachmentIds.length
      ? "media"
      : "text",

    attachments: attachmentIds,

    replyTo: replyTo || null,
    deliveredTo: [],
    readBy: [],
    hiddenFor: [],
  };

  let message;

  try {
    if (attachmentIds.length > 0) {
      const session =
        await mongoose.startSession();

      try {
        await session.withTransaction(async () => {
          const currentConversation =
            await requireMessagingPermission(
              conversationId,
              userId
            );

          if (replyTo) {
            const replyExists =
              await Message.exists({
                ...getVisibleMessageFilter(
                  currentConversation,
                  userId
                ),
                _id: replyTo,
                deletedAt: null,
              }).session(session);

            if (!replyExists) {
              throw createError(
                "Reply message is not available.",
                400
              );
            }
          }

          const messageId =
            new mongoose.Types.ObjectId();

          await linkAttachmentsToMessage({
            attachmentIds,
            userId,
            conversationId,
            messageId,
            session,
          });

          const createdMessages =
            await Message.create(
              [
                {
                  ...messageData,
                  _id: messageId,
                },
              ],
              { session }
            );

          message = createdMessages[0];

          await updateLastMessage(
            message,
            session
          );
        });

      } finally {
        await session.endSession();
      }

      message = await Message.findById(
        message._id
      );

    } else {
      message = await Message.create(
        messageData
      );

      await updateLastMessage(message);
    }

  } catch (error) {
    if (
      error.code !== 11000 &&
      error.statusCode !== 409
    ) {
      throw error;
    }

    const duplicate = await Message.findOne({
      senderId: userId,
      clientMessageId,
    });

    if (!duplicate) {
      throw error;
    }

    return existingMessageResult(
      duplicate,
      normalizedData,
      conversation,
      userId
    );
  }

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
  const conversation =
    await requireConversationMembership(
      conversationId,
      userId
    );

  const limit = Math.min(
    Math.max(
      Math.floor(Number(options.limit) || 30),
      1
    ),
    100
  );

  const filter = getVisibleMessageFilter(
    conversation,
    userId
  );

  if (options.before) {
    const cursor = await Message.findOne({
      ...filter,
      _id: options.before,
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
          "content senderId deletedAt createdAt type",
        match: {
          ...getVisibleMessageFilter(
            conversation,
            userId
          ),
          deletedAt: null,
        },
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

  await populateMessageAttachments(messages);

  const messagesWithReactions =
    await attachMessageReactions(
      messages.reverse()
    );

  return {
    messages: messagesWithReactions,
    hasMore,
    nextCursor,
  };
};

// AUTHORIZED MESSAGE LOOKUP

const getAuthorizedMessage = async (
  messageId,
  userId
) => {
  const message = await Message.findById(messageId);

  if (!message) {
    throw createError("Message not found.", 404);
  }

  const conversation =
    await requireConversationMembership(
      message.conversationId,
      userId
    );

  return {
    message,
    conversation,
  };
};

// EDIT MESSAGE OR MEDIA CAPTION

export const editMessage = async (
  userId,
  messageId,
  content
) => {
  const { message, conversation } =
    await getAuthorizedMessage(
      messageId,
      userId
    );

  if (String(message.senderId) !== String(userId)) {
    throw createError(
      "You can only edit your own messages.",
      403
    );
  }

  await requireMessagingPermission(
    message.conversationId,
    userId
  );

  if (
    typeof content !== "string" ||
    !content.trim() ||
    content.trim().length > 4000
  ) {
    throw createError(
      "Invalid message content.",
      400
    );
  }

  const updated = await Message.findOneAndUpdate(
    {
      ...getVisibleMessageFilter(
        conversation,
        userId
      ),
      _id: messageId,
      senderId: userId,
      deletedAt: null,
    },
    {
      $set: {
        content: content.trim(),
        editedAt: new Date(),
      },
    },
    {
      new: true,
      runValidators: true,
    }
  );

  if (!updated) {
    throw createError(
      "Message is no longer available.",
      409
    );
  }

  return {
    message: await populateMessage(updated),
    conversation,
  };
};

// DELETE FOR ME

export const deleteMessageForMe = async (
  userId,
  messageId
) => {
  const { message, conversation } =
    await getAuthorizedMessage(
      messageId,
      userId
    );

  await Message.updateOne(
    {
      _id: messageId,
      conversationId: conversation._id,
    },
    {
      $addToSet: {
        hiddenFor: userId,
      },
    }
  );

  return {
    messageId: String(message._id),
    conversationId: String(conversation._id),
    userId: String(userId),
  };
};

// UNSEND FOR EVERYONE

export const unsendMessage = async (
  userId,
  messageId
) => {
  const { message, conversation } =
    await getAuthorizedMessage(
      messageId,
      userId
    );

  if (String(message.senderId) !== String(userId)) {
    throw createError(
      "You can only unsend your own messages.",
      403
    );
  }

  const updated = await Message.findOneAndUpdate(
    {
      _id: messageId,
      conversationId: conversation._id,
      senderId: userId,
      deletedAt: null,
    },
    {
      $set: {
        content: "",
        deletedAt: new Date(),
        replyTo: null,
      },
    },
    {
      new: true,
    }
  );

  const deletedMessage =
    updated || await Message.findById(messageId);

  if (!deletedMessage) {
    throw createError("Message not found.", 404);
  }

  if (deletedMessage.deletedAt) {

    // Remove shared message pin
    try {
      await Conversation.updateOne(
        {
          _id: conversation._id,
          "pinnedMessages.messageId": deletedMessage._id,
        },
        {
          $pull: {
            pinnedMessages: {
              messageId: deletedMessage._id,
            },
          },
        },
        {
          timestamps: false,
        }
      );
    } catch (error) {
      console.error(
        "Message pin cleanup failed:",
        error.name
      );
    }

    try {
      await MessageReaction.deleteMany({
        messageId: deletedMessage._id,
      });

    } catch (error) {
      console.error(
        "Reaction cleanup failed:",
        error.name
      );
    }
  }

  return {
    message: await populateMessage(deletedMessage),
    conversation,
  };
};
