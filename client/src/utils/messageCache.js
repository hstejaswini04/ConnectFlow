const MAX_CACHED_CHATS = 20;
const MAX_CACHED_MESSAGES = 150;
const CACHE_TTL = 60000;

export const createMessageCache = () => {
  const entries = new Map();

  const getKey = (userId, conversationId) =>
    JSON.stringify([
      String(userId),
      String(conversationId),
    ]);

  // GET CACHED HISTORY

  const get = (userId, conversationId) => {
    if (!userId || !conversationId) {
      return null;
    }

    const key = getKey(
      userId,
      conversationId
    );

    const entry = entries.get(key);

    if (!entry) return null;

    if (Date.now() - entry.updatedAt > CACHE_TTL) {
      entries.delete(key);
      return null;
    }

    // Maintain least-recently-used ordering.

    entries.delete(key);
    entries.set(key, entry);

    return structuredClone(entry);
  };

  // STORE AUTHORIZED HISTORY

  const set = (
    userId,
    conversationId,
    history
  ) => {
    if (
      !userId ||
      !conversationId ||
      !Array.isArray(history?.messages)
    ) {
      return;
    }

    const key = getKey(
      userId,
      conversationId
    );

    const messages = history.messages.slice(
      -MAX_CACHED_MESSAGES
    );

    const truncated =
      history.messages.length >
      MAX_CACHED_MESSAGES;

    const entry = {
      messages: structuredClone(messages),

      hasMore:
        truncated || Boolean(history.hasMore),

      nextCursor: truncated
        ? messages[0]?._id || null
        : history.nextCursor || null,

      updatedAt: Date.now(),
    };

    entries.delete(key);
    entries.set(key, entry);

    while (entries.size > MAX_CACHED_CHATS) {
      const oldestKey =
        entries.keys().next().value;

      entries.delete(oldestKey);
    }
  };

  // INVALIDATE ONE CONVERSATION

  const invalidate = (
    userId,
    conversationId
  ) => {
    entries.delete(
      getKey(userId, conversationId)
    );
  };

  // CLEAR ALL CACHED HISTORY

  const clear = () => {
    entries.clear();
  };

  // REMOVE EXPIRED ENTRIES

  const prune = () => {
    const now = Date.now();

    for (const [key, entry] of entries) {
      if (now - entry.updatedAt > CACHE_TTL) {
        entries.delete(key);
      }
    }
  };

  // CACHE STATISTICS

  const getStats = () => {
    prune();

    let messageCount = 0;

    for (const entry of entries.values()) {
      messageCount += entry.messages.length;
    }

    return {
      conversations: entries.size,
      messages: messageCount,
    };
  };

  return {
    get,
    set,
    invalidate,
    clear,
    prune,
    getStats,
  };
};