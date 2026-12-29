import Conversation from "../models/Conversation.js";

import {
  saveMessage,
} from "../services/message.service.js";

import {
  getUnreadCount,
} from "../services/conversation.service.js";

import {
  sendMessageSchema,
} from "../validators/chat.validator.js";

import {
  requireActiveSocket,
} from "./socketAuth.js";

export const registerMessageEvents = (io, socket) => {
  const userId = socket.data.auth.userId;

  socket.on("message:send", async (payload, callback) => {
    const acknowledge =
      typeof callback === "function"
        ? callback
        : () => {};

    try {
      await requireActiveSocket(socket);

      const result =
        sendMessageSchema.safeParse(payload);

      if (!result.success) {
        return acknowledge({
          success: false,
          message: "Invalid message data",
        });
      }

      const { message, created } =
        await saveMessage(userId, result.data);

      const conversation =
        await Conversation.findById(
          result.data.conversationId
        );

      if (!conversation) {
        return acknowledge({
          success: false,
          message: "Conversation not found",
        });
      }

      const messageData = message.toJSON();

      if (created) {
        const rooms = conversation.members.map(
          (member) =>
            `user:${member.userId.toString()}`
        );

        io.to(rooms).emit(
          "message:new",
          messageData
        );
      }

      acknowledge({
        success: true,
        message: messageData,
        created,
      });

      if (created) {
        try {
          await Promise.all(
            conversation.members.map(
              async (member) => {
                const memberId =
                  member.userId.toString();

                const unreadCount =
                  await getUnreadCount(
                    conversation,
                    memberId
                  );

                io.to(`user:${memberId}`).emit(
                  "conversation:unread",
                  {
                    conversationId:
                      conversation._id.toString(),
                    unreadCount,
                  }
                );
              }
            )
          );
        } catch (error) {
          console.error(
            "Unread count update failed:",
            error.name
          );
        }
      }
    } catch (error) {
      acknowledge({
        success: false,

        message:
          error.statusCode &&
          error.statusCode < 500
            ? error.message
            : "Unable to send message",
      });
    }
  });
};