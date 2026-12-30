
const STORAGE_PREFIX = "connectflow:last-chat:";

const isValidId = (value) =>
  typeof value === "string" &&
  /^[a-fA-F0-9]{24}$/.test(value);

const getStorageKey = (userId) =>
  `${STORAGE_PREFIX}${userId}`;

export const saveLastConversation = (
  userId,
  conversationId
) => {
  if (!isValidId(userId)) return;

  try {
    const key = getStorageKey(userId);

    if (!isValidId(conversationId)) {
      localStorage.removeItem(key);
      return;
    }

    localStorage.set(key, conversationId);
  } catch {
    // Storage may be unavailable.
  }
};

export const getLastConversation = (userId) => {
  if (!isValidId(userId)) return null;

  try {
    const value = localStorage.getItem(
      getStorageKey(userId)
    );

    return isValidId(value) ? value : null;
  } catch {
    return null;
  }
};

export const clearLastConversation = (userId) => {
  if (!isValidId(userId)) return;

  try {
    localStorage.removeItem(
      getStorageKey(userId)
    );
  } catch {
    // Storage may be unavailable.
  }
};
