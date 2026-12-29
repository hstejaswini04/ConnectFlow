import api from "../api/axios";

// GET CONVERSATIONS

export const getConversations = async () => {
  const { data } = await api.get("/conversations");
  return data.conversations;
};

export const getConversation = async (id) => {
  const { data } = await api.get(
    `/conversations/${id}`
  );

  return data.conversation;
};

// DISCOVER AND SEARCH USERS

export const discoverUsers = async () => {
  const { data } = await api.get("/users/discover");
  return data.users;
};

export const searchUsers = async (query) => {
  const { data } = await api.get("/users/search", {
    params: { q: query },
  });

  return data.users;
};

// CREATE PRIVATE CHAT

export const createPrivateChat = async (userId) => {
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
  before
) => {
  const { data } = await api.get(
    `/messages/${conversationId}`,
    {
      params: {
        limit: 30,
        ...(before ? { before } : {}),
      },
    }
  );

  return data;
};

// CLEAR CHAT FOR CURRENT USER

export const clearChat = async (conversationId) => {
  const { data } = await api.patch(
    `/conversations/${conversationId}/clear`
  );

  return data;
};

// DELETE CHAT FOR CURRENT USER

export const deleteChat = async (conversationId) => {
  const { data } = await api.delete(
    `/conversations/${conversationId}`
  );

  return data;
};

// REOPEN DELETED CHAT

export const reopenChat = async (conversationId) => {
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
      getId(member.userId) !== userId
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
    getOtherMember(conversation, userId)?.name ||
    "Conversation"
  );
};

// FORMAT MESSAGE TIME

export const formatTime = (value) => {
  if (!value) return "";

  return new Date(value).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
};