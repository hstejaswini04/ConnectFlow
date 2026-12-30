import api from "../api/axios";

// HISTORY CONFIGURATION

export const DEFAULT_HISTORY_LIMIT = 30;
export const MAX_HISTORY_LIMIT = 100;

// GET CONVERSATIONS

export const getConversations = async (
  { signal } = {}
) => {
  const { data } = await api.get(
    "/conversations",
    { signal }
  );

  return data.conversations;
};

// GET SINGLE CONVERSATION

export const getConversation = async (
  id,
  { signal } = {}
) => {
  const { data } = await api.get(
    `/conversations/${id}`,
    { signal }
  );

  return data.conversation;
};

// DISCOVER USERS

export const discoverUsers = async () => {
  const { data } = await api.get(
    "/users/discover"
  );

  return data.users;
};

// SEARCH USERS

export const searchUsers = async (query) => {
  const { data } = await api.get(
    "/users/search",
    {
      params: {
        q: query,
      },
    }
  );

  return data.users;
};

// CREATE PRIVATE CHAT

export const createPrivateChat = async (
  userId
) => {
  const { data } = await api.post(
    "/conversations/private",
    { userId }
  );

  return data.conversation;
};

// CREATE GROUP CHAT

export const createGroupChat = async (
  name,
  memberIds
) => {
  const { data } = await api.post(
    "/conversations/group",
    { name, memberIds }
  );

  return data.conversation;
};

// GET MESSAGE HISTORY

export const getMessages = async (
  conversationId,
  before,
  options = {}
) => {
  if (!conversationId) {
    throw new Error(
      "Conversation ID is required."
    );
  }

  const {
    signal,
    limit = DEFAULT_HISTORY_LIMIT,
  } = options;

  const numericLimit = Number(limit);

  const safeLimit = Number.isFinite(
    numericLimit
  )
    ? Math.min(
        MAX_HISTORY_LIMIT,
        Math.max(
          1,
          Math.trunc(numericLimit)
        )
      )
    : DEFAULT_HISTORY_LIMIT;

  const { data } = await api.get(
    `/messages/${conversationId}`,
    {
      signal,

      params: {
        limit: safeLimit,

        ...(before
          ? { before }
          : {}),
      },
    }
  );

  return data;
};

// GET LATEST MESSAGES

export const getLatestMessages = async (
  conversationId,
  options = {}
) => {
  return getMessages(
    conversationId,
    undefined,
    options
  );
};

// GET OLDER MESSAGES

export const getOlderMessages = async (
  conversationId,
  before,
  options = {}
) => {
  if (!before) {
    throw new Error(
      "Pagination cursor is required."
    );
  }

  return getMessages(
    conversationId,
    before,
    options
  );
};

// CHECK CANCELED REQUEST

export const isCanceledRequest = (
  error
) =>
  error?.code === "ERR_CANCELED" ||
  error?.name === "CanceledError" ||
  error?.name === "AbortError";

// CLEAR CHAT FOR CURRENT USER

export const clearChat = async (
  conversationId
) => {
  const { data } = await api.patch(
    `/conversations/${conversationId}/clear`
  );

  return data;
};

// DELETE CHAT FOR CURRENT USER

export const deleteChat = async (
  conversationId
) => {
  const { data } = await api.delete(
    `/conversations/${conversationId}`
  );

  return data;
};

// REOPEN DELETED CHAT

export const reopenChat = async (
  conversationId
) => {
  const { data } = await api.patch(
    `/conversations/${conversationId}/reopen`
  );

  return data;
};

// GET OBJECT ID

export const getId = (value) =>
  typeof value === "string"
    ? value
    : value?._id || value?.id || "";

// GET OTHER CONVERSATION MEMBER

export const getOtherMember = (
  conversation,
  userId
) =>
  conversation?.members?.find(
    (member) =>
      getId(member.userId) !== getId(userId)
  )?.userId;

// GET CHAT NAME

export const getChatName = (
  conversation,
  userId
) => {
  if (conversation?.type === "group") {
    return conversation.name || "Group chat";
  }

  return (
    getOtherMember(
      conversation,
      userId
    )?.name || "Conversation"
  );
};

// FORMAT MESSAGE TIME

export const formatTime = (value) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
};

// PIN OR UNPIN CHAT

export const setChatPin = async (
  conversationId,
  pinned
) => {
  if (
    !/^[a-f0-9]{24}$/i.test(conversationId) ||
    typeof pinned !== "boolean"
  ) {
    throw new Error("Invalid pin request.");
  }

  const { data } = await api.patch(
    `/conversations/${conversationId}/pin`,
    { pinned }
  );

  return data.conversation;
};