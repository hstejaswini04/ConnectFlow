
import { useEffect } from "react";

import {
  ALL_REACTIONS,
} from "../services/reaction.service";

const isValidId = (value) =>
  typeof value === "string" &&
  /^[a-f0-9]{24}$/i.test(value);

const normalizeReactions = (reactions) => {
  const unique = new Map();

  for (const reaction of reactions) {
    if (
      !reaction ||
      !isValidId(reaction.userId) ||
      !ALL_REACTIONS.includes(reaction.emoji)
    ) {
      continue;
    }

    unique.set(reaction.userId, {
      userId: reaction.userId,
      emoji: reaction.emoji,
    });
  }

  return Array.from(unique.values());
};

export default function useReactionUpdates({
  socket,
  activeId,
  setMessages,
  onInvalidate,
}) {
  useEffect(() => {
    if (!socket) return;

    const handleReactionUpdate = (payload) => {
      if (
        !payload ||
        !isValidId(payload.messageId) ||
        !isValidId(payload.conversationId) ||
        !Array.isArray(payload.reactions)
      ) {
        return;
      }

      // Invalidate cached history when necessary.
      onInvalidate?.(payload.conversationId);

      // Ignore updates for inactive conversations.
      if (
        String(payload.conversationId) !==
        String(activeId)
      ) {
        return;
      }

      const reactions = normalizeReactions(
        payload.reactions
      );

      setMessages((previous) =>
        previous.map((message) => {
          if (
            String(message._id) !==
              payload.messageId ||
            message.deletedAt
          ) {
            return message;
          }

          return {
            ...message,
            reactions,
          };
        })
      );
    };

    socket.on(
      "reaction:update",
      handleReactionUpdate
    );

    return () => {
      socket.off(
        "reaction:update",
        handleReactionUpdate
      );
    };
  }, [
    socket,
    activeId,
    setMessages,
    onInvalidate,
  ]);
}
