import Message from "../models/Message.js";
import Conversation from "../models/Conversation.js";

import {
  messageIdSchema,
  conversationIdSchema,
} from "../validators/chat.validator.js";

import {
  requireActiveSocket,
} from "./socketAuth.js";

import {
  requireMessagingPermission,
} from "../services/chatPermission.service.js";

import {
  getUnreadCount,
} from "../services/conversation.service.js";

const getAck = (callback) =>
  typeof callback === "function"
    ? callback
    : () => {};

const emitToMembers = (
  io,
  conversation,
  event,
  payload
) => {
  for (const member of conversation.members) {
    io.to(`user:${member.userId}`).emit(
      event,
      payload
    );
  }
};

const getErrorMessage = (error) =>
  error.statusCode && error.statusCode < 500
    ? error.message
    : "Receipt operation unavailable.";

export const registerReceiptEvents = (
  io,
  socket
) => {
  // MESSAGE DELIVERY RECEIPT

  socket.on(
    "message:delivered",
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

        const userId = String(
          socket.data.auth.userId
        );

        const { messageId } = result.data;

        const message = await Message.findOne({
          _id: messageId,
          deletedAt: null,
        }).select(
          "_id conversationId senderId"
        );

        if (!message) {
          return ack({
            success: false,
            message: "Message not available.",
          });
        }

        const conversation =
          await requireMessagingPermission(
            message.conversationId,
            userId
          );

        // A sender cannot acknowledge
        // their own message as delivered.

        if (
          String(message.senderId) === userId
        ) {
          return ack({
            success: true,
          });
        }

        const deliveredAt = new Date();

        const updated = await Message.updateOne(
          {
            _id: messageId,

            conversationId: conversation._id,

            deletedAt: null,

            "deliveredTo.userId": {
              $ne: userId,
            },
          },
          {
            $push: {
              deliveredTo: {
                userId,
                at: deliveredAt,
              },
            },
          }
        );

        if (updated.modifiedCount > 0) {
          emitToMembers(
            io,
            conversation,
            "message:receipt",
            {
              messageId: String(message._id),

              conversationId: String(
                conversation._id
              ),

              userId,

              status: "delivered",

              at: deliveredAt,
            }
          );
        }

        return ack({
          success: true,
        });
      } catch (error) {
        return ack({
          success: false,
          message: getErrorMessage(error),
        });
      }
    }
  );

  // CONVERSATION READ RECEIPT

  socket.on(
    "conversation:read",
    async (payload, callback) => {
      const ack = getAck(callback);

      try {
        await requireActiveSocket(socket);

        const result =
          conversationIdSchema.safeParse(
            payload
          );

        if (!result.success) {
          return ack({
            success: false,
            message: "Invalid conversation ID.",
          });
        }

        const userId = String(
          socket.data.auth.userId
        );

        const { conversationId } =
          result.data;

        const conversation =
          await requireMessagingPermission(
            conversationId,
            userId
          );

        const readAt = new Date();

        const messageFilter = {
          conversationId,

          senderId: {
            $ne: userId,
          },

          deletedAt: null,

          createdAt: {
            $lte: readAt,
          },
        };

        // Reading implies delivery.

        await Message.updateMany(
          {
            ...messageFilter,

            "deliveredTo.userId": {
              $ne: userId,
            },
          },
          {
            $push: {
              deliveredTo: {
                userId,
                at: readAt,
              },
            },
          }
        );

        // Prevent duplicate read receipts.

        await Message.updateMany(
          {
            ...messageFilter,

            "readBy.userId": {
              $ne: userId,
            },
          },
          {
            $push: {
              readBy: {
                userId,
                at: readAt,
              },
            },
          }
        );

        // Never move the last-read timestamp
        // backwards across multiple devices.

        const updatedConversation =
          await Conversation.findOneAndUpdate(
            {
              _id: conversationId,

              "members.userId": userId,
            },
            {
              $max: {
                "members.$.lastReadAt":
                  readAt,
              },
            },
            {
              new: true,
            }
          );

        if (!updatedConversation) {
          return ack({
            success: false,
            message:
              "Conversation not available.",
          });
        }

        emitToMembers(
          io,
          updatedConversation,
          "conversation:read",
          {
            conversationId,
            userId,
            readAt,
          }
        );

        const unreadCount =
          await getUnreadCount(
            updatedConversation,
            userId
          );

        io.to(`user:${userId}`).emit(
          "conversation:unread",
          {
            conversationId,
            unreadCount,
          }
        );

        return ack({
          success: true,
          unreadCount,
        });
      } catch (error) {
        return ack({
          success: false,
          message: getErrorMessage(error),
        });
      }
    }
  );
};