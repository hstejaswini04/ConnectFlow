
import api from "../api/axios";

export const QUICK_REACTIONS = Object.freeze([
  "❤️",
  "👍",
  "😂",
  "😮",
  "😢",
  "🙏",
  "🔥",
]);

export const ALL_REACTIONS = Object.freeze([
  "❤️", "👍", "👎", "😂", "😮",
  "😢", "😡", "🙏", "🔥", "🎉",
  "😍", "🥰", "👏", "💯", "🤔",
  "💀", "😭", "✨", "🫶", "😊",
  "🤣", "🤩", "💜", "💙", "💚",
]);

const validateMessageId = (messageId) => {
  if (
    typeof messageId !== "string" ||
    !/^[a-f0-9]{24}$/i.test(messageId)
  ) {
    throw new Error("Invalid message ID.");
  }
};

// ADD OR CHANGE REACTION

export const setMessageReaction = async (
  messageId,
  emoji
) => {
  validateMessageId(messageId);

  if (!ALL_REACTIONS.includes(emoji)) {
    throw new Error("Unsupported reaction.");
  }

  const { data } = await api.put(
    `/reactions/${messageId}`,
    { emoji }
  );

  return data.reaction;
};

// REMOVE REACTION

export const removeMessageReaction = async (
  messageId
) => {
  validateMessageId(messageId);

  const { data } = await api.delete(
    `/reactions/${messageId}`
  );

  return data.reaction;
};

// GET MESSAGE REACTIONS

export const getMessageReactions = async (
  messageId,
  { signal } = {}
) => {
  validateMessageId(messageId);

  const { data } = await api.get(
    `/reactions/${messageId}`,
    { signal }
  );

  return data.reactions || [];
};

// GROUP REACTIONS BY EMOJI

export const groupReactions = (
  reactions = [],
  currentUserId
) => {
  const groups = new Map();

  for (const reaction of reactions) {
    if (
      !reaction?.userId ||
      !ALL_REACTIONS.includes(reaction.emoji)
    ) {
      continue;
    }

    if (!groups.has(reaction.emoji)) {
      groups.set(reaction.emoji, {
        emoji: reaction.emoji,
        count: 0,
        userIds: [],
        reactedByMe: false,
      });
    }

    const group = groups.get(reaction.emoji);

    const userId = String(reaction.userId);

    if (group.userIds.includes(userId)) {
      continue;
    }

    group.userIds.push(userId);

    group.count += 1;

    if (userId === String(currentUserId)) {
      group.reactedByMe = true;
    }
  }

  return [...groups.values()].sort(
    (first, second) =>
      second.count - first.count
  );
};
