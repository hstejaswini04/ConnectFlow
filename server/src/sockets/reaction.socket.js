
import Message from "../models/Message.js";
import Conversation from "../models/Conversation.js";
import MessageReaction from "../models/MessageReaction.js";

import {
  requireMessagingPermission,
} from "../services/chatPermission.service.js";

import {
  getVisibleMessageFilter,
} from "../services/message.service.js";

import {
  requireActiveSocket,
} from "./socketAuth.js";

export const broadcastReactionUpdate = async (result) => {
  try {
    if (
      !result?.messageId ||
      !result?.conversationId ||
      !result?.userId
    ) {
      return;
    }

    const { getIO } = await import("./index.js");

    const io = getIO();

    const message = await Message.findOne({
      _id: result.messageId,
      conversationId: result.conversationId,
      deletedAt: null,
    })
      .select("_id conversationId createdAt hiddenFor")
      .lean();

    if (!message) {
      return;
    }

    const conversation = await Conversation.findById(
      message.conversationId
    );

    if (!conversation) {
      return;
    }

    // Retrieve the latest saved reaction state.

    const reactions = await MessageReaction.find({
      messageId: message._id,
    })
      .select("userId emoji -_id")
      .lean();

    const payload = {
      messageId: String(message._id),
      conversationId: String(message.conversationId),

      reactions: reactions.map((reaction) => ({
        userId: String(reaction.userId),
        emoji: reaction.emoji,
      })),
    };

    // Check every recipient independently.
    // Never broadcast blindly to the entire conversation.

    await Promise.allSettled(
      conversation.members.map(async (member) => {
        const recipientId = String(
          member.userId?._id || member.userId
        );

        const sockets = await io
          .in(`user:${recipientId}`)
          .fetchSockets();

        if (!sockets.length) {
          return;
        }

        const authorizedConversation =
          await requireMessagingPermission(
            String(conversation._id),
            recipientId
          );

        const visible = await Message.exists({
          ...getVisibleMessageFilter(
            authorizedConversation,
            recipientId
          ),
          _id: message._id,
          deletedAt: null,
        });

        if (!visible) {
          return;
        }

        for (const remoteSocket of sockets) {
          const socket = io.sockets.sockets.get(
            remoteSocket.id
          );

          if (
            !socket ||
            !socket.connected ||
            String(socket.data.auth?.userId) !==
              recipientId
          ) {
            continue;
          }

          try {
            await requireActiveSocket(socket);

            if (socket.connected) {
              socket.emit(
                "reaction:update",
                payload
              );
            }
          } catch {
            // Do not deliver to invalid sessions.
          }
        }
      })
    );
  } catch (error) {
    console.error(
      "Reaction broadcast failed:",
      error.name
    );
  }
};
