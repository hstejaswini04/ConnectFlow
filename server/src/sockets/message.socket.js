import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";

import {
  saveMessage,
  editMessage,
  deleteMessageForMe,
  unsendMessage,
  getVisibleMessageFilter,
} from "../services/message.service.js";

import {
  getUnreadCount,
} from "../services/conversation.service.js";

import {
  sendMessageSchema,
  editMessageSchema,
  messageIdSchema,
} from "../validators/chat.validator.js";

import {
  requireActiveSocket,
} from "./socketAuth.js";

const getAck = (callback) =>
  typeof callback === "function"
    ? callback
    : () => {};

const getErrorMessage = (error) =>
  error.statusCode && error.statusCode < 500
    ? error.message
    : "Message operation failed.";

const updateUnreadCounts = async (
  io,
  conversationId
) => {
  const conversation =
    await Conversation.findById(conversationId);

  if (!conversation) return;

  await Promise.all(
    conversation.members.map(async (member) => {
      const userId = String(member.userId);

      const unreadCount = await getUnreadCount(
        conversation,
        userId
      );

      io.to(`user:${userId}`).emit(
        "conversation:unread",
        {
          conversationId: String(conversationId),
          unreadCount,
        }
      );
    })
  );
};

const safelyUpdateUnread = async (
  io,
  conversationId
) => {
  try {
    await updateUnreadCounts(io, conversationId);
  } catch (error) {
    console.error(
      "Unread synchronization failed:",
      error.name
    );
  }
};

// SEND ONLY TO MEMBERS WHO CAN VIEW THE MESSAGE

const emitVisibleMessage = async (
  io,
  conversationId,
  messageId,
  event
) => {
  const conversation =
    await Conversation.findById(conversationId);

  if (!conversation) return;

  await Promise.all(
    conversation.members.map(async (member) => {
      const userId = String(member.userId);

      const filter = getVisibleMessageFilter(
        conversation,
        userId
      );

      const message = await Message.findOne({
        ...filter,
        _id: messageId,
      }).populate([
        {
          path: "senderId",
          select: "name username avatar",
        },
        {
          path: "replyTo",
          select: "content senderId deletedAt createdAt",
          match: {
            ...filter,
            deletedAt: null,
          },
          populate: {
            path: "senderId",
            select: "name username avatar",
          },
        },
      ]);

      if (!message) return;

      io.to(`user:${userId}`).emit(
        event,
        message.toJSON()
      );
    })
  );
};

export const registerMessageEvents = (
  io,
  socket
) => {
  const userId = String(
    socket.data.auth.userId
  );

  // SEND MESSAGE

  socket.on(
    "message:send",
    async (payload, callback) => {
      const ack = getAck(callback);

      try {
        await requireActiveSocket(socket);

        const result =
          sendMessageSchema.safeParse(payload);

        if (!result.success) {
          return ack({
            success: false,
            message: "Invalid message data.",
          });
        }

        const { message, created } =
          await saveMessage(
            userId,
            result.data
          );

        if (created) {
          await emitVisibleMessage(
            io,
            result.data.conversationId,
            message._id,
            "message:new"
          );
        }

        ack({
          success: true,
          message: message.toJSON(),
          created,
        });

        if (created) {
          await safelyUpdateUnread(
            io,
            result.data.conversationId
          );
        }
      } catch (error) {
        ack({
          success: false,
          message: getErrorMessage(error),
        });
      }
    }
  );

  // EDIT MESSAGE

  socket.on(
    "message:edit",
    async (payload, callback) => {
      const ack = getAck(callback);

      try {
        await requireActiveSocket(socket);

        const result =
          editMessageSchema.safeParse(payload);

        if (!result.success) {
          return ack({
            success: false,
            message: "Invalid message data.",
          });
        }

        const { message, conversation } =
          await editMessage(
            userId,
            result.data.messageId,
            result.data.content
          );

        await emitVisibleMessage(
          io,
          conversation._id,
          message._id,
          "message:updated"
        );

        ack({
          success: true,
          message: message.toJSON(),
        });
      } catch (error) {
        ack({
          success: false,
          message: getErrorMessage(error),
        });
      }
    }
  );

  // DELETE MESSAGE FOR CURRENT USER

  socket.on(
    "message:delete-for-me",
    async (payload, callback) => {
      const ack = getAck(callback);

      try {
        await requireActiveSocket(socket);

        const result =
          messageIdSchema.safeParse(payload);

        if (!result.success) {
          return ack({
            success: false,
            message: "Invalid message ID.",
          });
        }

        const data = await deleteMessageForMe(
          userId,
          result.data.messageId
        );

        // Only notify this user's devices.

        io.to(`user:${userId}`).emit(
          "message:hidden",
          data
        );

        ack({
          success: true,
          ...data,
        });

        await safelyUpdateUnread(
          io,
          data.conversationId
        );
      } catch (error) {
        ack({
          success: false,
          message: getErrorMessage(error),
        });
      }
    }
  );

  // UNSEND MESSAGE FOR EVERYONE

  socket.on(
    "message:unsend",
    async (payload, callback) => {
      const ack = getAck(callback);

      try {
        await requireActiveSocket(socket);

        const result =
          messageIdSchema.safeParse(payload);

        if (!result.success) {
          return ack({
            success: false,
            message: "Invalid message ID.",
          });
        }

        const { message, conversation } =
          await unsendMessage(
            userId,
            result.data.messageId
          );

        await emitVisibleMessage(
          io,
          conversation._id,
          message._id,
          "message:updated"
        );

        ack({
          success: true,
          messageId: String(message._id),
          conversationId: String(conversation._id),
        });

        await safelyUpdateUnread(
          io,
          conversation._id
        );
      } catch (error) {
        ack({
          success: false,
          message: getErrorMessage(error),
        });
      }
    }
  );
};