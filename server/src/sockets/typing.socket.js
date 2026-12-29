import {
  typingSchema,
} from "../validators/chat.validator.js";

import {
  requireActiveSocket,
} from "./socketAuth.js";

import {
  requireMessagingPermission,
} from "../services/chatPermission.service.js";

export const registerTypingEvents = (
  io,
  socket
) => {
  const activeTyping = new Map();

  const emitTyping = (
    conversationId,
    rooms,
    isTyping
  ) => {
    const auth = socket.data.auth;

    if (!auth) return;

    const payload = {
      conversationId,
      userId: auth.userId,
      username: auth.user.username,
      name: auth.user.name,
      isTyping,
    };

    for (const room of rooms) {
      io.to(room).emit(
        "typing:update",
        payload
      );
    }
  };

  const stopTyping = (conversationId) => {
    const existing =
      activeTyping.get(conversationId);

    if (!existing) return;

    clearTimeout(existing.timer);

    emitTyping(
      conversationId,
      existing.rooms,
      false
    );

    activeTyping.delete(conversationId);
  };

  socket.on(
    "typing:set",
    async (payload, callback) => {
      const ack =
        typeof callback === "function"
          ? callback
          : () => {};

      try {
        await requireActiveSocket(socket);

        const result =
          typingSchema.safeParse(payload);

        if (!result.success) {
          return ack({
            success: false,
            message: "Invalid typing data.",
          });
        }

        const {
          conversationId,
          isTyping,
        } = result.data;

        if (!isTyping) {
          stopTyping(conversationId);

          return ack({
            success: true,
          });
        }

        const userId =
          socket.data.auth.userId;

        const conversation =
          await requireMessagingPermission(
            conversationId,
            userId
          );

        const rooms = conversation.members
          .filter(
            (member) =>
              String(member.userId) !==
              String(userId)
          )
          .map(
            (member) =>
              `user:${member.userId}`
          );

        const previous =
          activeTyping.get(conversationId);

        if (previous) {
          clearTimeout(previous.timer);
        } else {
          emitTyping(
            conversationId,
            rooms,
            true
          );
        }

        const timer = setTimeout(() => {
          stopTyping(conversationId);
        }, 3000);

        activeTyping.set(conversationId, {
          timer,
          rooms,
        });

        return ack({
          success: true,
        });
      } catch (error) {
        return ack({
          success: false,
          message:
            error.statusCode &&
            error.statusCode < 500
              ? error.message
              : "Typing event unavailable.",
        });
      }
    }
  );

  socket.on("disconnect", () => {
    for (const conversationId of activeTyping.keys()) {
      stopTyping(conversationId);
    }

    activeTyping.clear();
  });
};