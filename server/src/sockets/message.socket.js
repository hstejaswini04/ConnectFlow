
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
  populateMessageAttachments,
} from "../services/attachmentLink.service.js";

import {
  getUnreadCount,
} from "../services/conversation.service.js";

import {
  requireMessagingPermission,
} from "../services/chatPermission.service.js";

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

// UPDATE UNREAD COUNTS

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
    await updateUnreadCounts(
      io,
      conversationId
    );
  } catch (error) {
    console.error(
      "Unread synchronization failed:",
      error.name
    );
  }
};

// BROADCAST AUTHORIZED TEXT AND MEDIA MESSAGES

const emitVisibleMessage = async (
  io,
  conversationId,
  messageId,
  event
) => {
  const conversation =
    await Conversation.findById(conversationId);

  if (!conversation) return;

  const results = await Promise.allSettled(
    conversation.members.map(async (member) => {
      const userId = String(member.userId);

      const sockets = await io
        .in(`user:${userId}`)
        .fetchSockets();

      if (!sockets.length) return;

      if (event === "message:new") {
        await requireMessagingPermission(
          conversationId,
          userId
        );
      }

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
          select:
            "content senderId deletedAt createdAt type",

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

      await populateMessageAttachments([
        message,
      ]);

      const payload = message.toJSON();

      for (const remoteSocket of sockets) {
        const recipientSocket =
          io.sockets.sockets.get(
            remoteSocket.id
          );

        if (
          !recipientSocket?.connected ||
          String(
            recipientSocket.data.auth?.userId
          ) !== userId
        ) {
          continue;
        }

        try {
          await requireActiveSocket(
            recipientSocket
          );

          recipientSocket.emit(
            event,
            payload
          );
        } catch {
          // Skip inactive or unauthorized sessions.
        }
      }
    })
  );

  for (const result of results) {
    if (result.status === "rejected") {
      const error = result.reason;

      if (
        error?.statusCode !== 403 &&
        error?.statusCode !== 404
      ) {
        console.error(
          "Message delivery failed:",
          error?.name || "UnknownError"
        );
      }
    }
  }
};

const safelyEmitMessage = async (
  io,
  conversationId,
  messageId,
  event
) => {
  try {
    await emitVisibleMessage(
      io,
      conversationId,
      messageId,
      event
    );
  } catch (error) {
    console.error(
      "Message broadcast failed:",
      error.name
    );
  }
};

// REGISTER SOCKET EVENTS

export const registerMessageEvents = (
  io,
  socket
) => {
  const userId = String(
    socket.data.auth.userId
  );

  // SEND TEXT OR MEDIA MESSAGE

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

        // Acknowledge the saved message before
        // performing recipient synchronization.

        ack({
          success: true,
          message: message.toJSON(),
          created,
        });

        if (created) {
          await safelyEmitMessage(
            io,
            result.data.conversationId,
            message._id,
            "message:new"
          );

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

  // EDIT MESSAGE OR MEDIA CAPTION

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

        ack({
          success: true,
          message: message.toJSON(),
        });

        await safelyEmitMessage(
          io,
          conversation._id,
          message._id,
          "message:updated"
        );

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

        ack({
          success: true,
          messageId: String(message._id),
          conversationId: String(
            conversation._id
          ),
        });

        await safelyEmitMessage(
          io,
          conversation._id,
          message._id,
          "message:updated"
        );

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
