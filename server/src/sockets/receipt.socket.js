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

import {
  getVisibleMessageFilter,
} from "../services/message.service.js";

const getAck = (callback) =>
  typeof callback === "function"
    ? callback
    : () => {};

const getErrorMessage = (error) =>
  error.statusCode && error.statusCode < 500
    ? error.message
    : "Receipt operation unavailable.";

const emitReceipt = async (
  io,
  conversation,
  messageId,
  payload
) => {
  await Promise.all(
    conversation.members.map(async (member) => {
      const memberId = String(member.userId);

      const visible = await Message.exists({
        ...getVisibleMessageFilter(
          conversation,
          memberId
        ),
        _id: messageId,
        deletedAt: null,
      });

      if (!visible) return;

      io.to(`user:${memberId}`).emit(
        "message:receipt",
        payload
      );
    })
  );
};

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

        const visibleFilter =
          getVisibleMessageFilter(
            conversation,
            userId
          );

        const visible = await Message.exists({
          ...visibleFilter,
          _id: messageId,
          deletedAt: null,
        });

        if (!visible) {
          return ack({
            success: false,
            message: "Message not available.",
          });
        }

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
            ...visibleFilter,
            _id: messageId,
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
          await emitReceipt(
            io,
            conversation,
            messageId,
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

        const visibleFilter =
          getVisibleMessageFilter(
            conversation,
            userId
          );

        const messageFilter = {
          ...visibleFilter,

          senderId: {
            $ne: userId,
          },

          deletedAt: null,

          createdAt: {
            ...(visibleFilter.createdAt || {}),
            $lte: readAt,
          },
        };

        // Identify messages requiring
        // a new read receipt.

        const unreadMessages =
          await Message.find({
            ...messageFilter,

            "readBy.userId": {
              $ne: userId,
            },
          }).select("_id");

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

        const updatedConversation =
          await Conversation.findOneAndUpdate(
            {
              _id: conversationId,
              "members.userId": userId,
            },
            {
              $max: {
                "members.$.lastReadAt": readAt,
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

        // Send individual read receipts instead
        // of marking every historical message read.

        for (const message of unreadMessages) {
          const recorded = await Message.exists({
            ...messageFilter,
            _id: message._id,
            "readBy.userId": userId,
          });

          if (!recorded) continue;

          await emitReceipt(
            io,
            updatedConversation,
            message._id,
            {
              messageId: String(message._id),
              conversationId,
              userId,
              status: "read",
              at: readAt,
            }
          );
        }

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