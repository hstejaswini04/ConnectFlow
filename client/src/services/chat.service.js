import api from "../api/axios";

export const getConversations = async () => {
  const { data } = await api.get("/conversations");
  return data.conversations;
};

export const getConversation = async (id) => {
  const { data } = await api.get(`/conversations/${id}`);
  return data.conversation;
};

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

export const createPrivateChat = async (userId) => {
  const { data } = await api.post(
    "/conversations/private",
    { userId }
  );

  return data.conversation;
};

export const createGroupChat = async (name, memberIds) => {
  const { data } = await api.post(
    "/conversations/group",
    { name, memberIds }
  );

  return data.conversation;
};

export const getMessages = async (conversationId, before) => {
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

export const getId = (value) =>
  typeof value === "string"
    ? value
    : value?._id || value?.id || "";

export const getOtherMember = (conversation, userId) =>
  conversation?.members?.find(
    (member) => getId(member.userId) !== userId
  )?.userId;

export const getChatName = (conversation, userId) => {
  if (conversation?.type === "group") {
    return conversation.name || "Group chat";
  }

  return getOtherMember(conversation, userId)?.name
    || "Conversation";
};

export const formatTime = (value) => {
  if (!value) return "";

  return new Date(value).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
};