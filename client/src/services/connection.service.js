import api from "../api/axios.js";

// SEARCH EXACT USERNAME

export const searchByUsername = async (username) => {
  const normalizedUsername = username
    .trim()
    .replace(/^@/, "")
    .toLowerCase();

  if (!/^[a-z0-9_]{3,25}$/.test(normalizedUsername)) {
    throw new Error("Enter a valid username.");
  }

  const { data } = await api.get("/users/search", {
    params: {
      username: normalizedUsername,
    },
  });

  return data.users || [];
};

// GET ACCEPTED CONNECTIONS

export const getConnections = async () => {
  const { data } = await api.get("/connections");

  return data.users || [];
};

// GET INCOMING REQUESTS

export const getIncomingRequests = async () => {
  const { data } = await api.get(
    "/connections/incoming"
  );

  return data.requests || [];
};

// GET OUTGOING REQUESTS

export const getOutgoingRequests = async () => {
  const { data } = await api.get(
    "/connections/outgoing"
  );

  return data.requests || [];
};

// GET BLOCKED USERS

export const getBlockedUsers = async () => {
  const { data } = await api.get(
    "/connections/blocked"
  );

  return data.users || [];
};

// SEND CONNECTION REQUEST

export const sendConnectionRequest = async (
  userId
) => {
  const { data } = await api.post(
    "/connections/request",
    { userId }
  );

  return data;
};

// ACCEPT CONNECTION REQUEST

export const acceptConnectionRequest = async (
  connectionId
) => {
  const { data } = await api.post(
    "/connections/accept",
    { connectionId }
  );

  return data;
};

// DECLINE CONNECTION REQUEST

export const declineConnectionRequest = async (
  connectionId
) => {
  const { data } = await api.post(
    "/connections/decline",
    { connectionId }
  );

  return data;
};

// CANCEL CONNECTION REQUEST

export const cancelConnectionRequest = async (
  connectionId
) => {
  const { data } = await api.post(
    "/connections/cancel",
    { connectionId }
  );

  return data;
};

// REMOVE CONNECTION

export const removeConnection = async (
  userId
) => {
  const { data } = await api.post(
    "/connections/remove",
    { userId }
  );

  return data;
};

// BLOCK USER

export const blockUser = async (userId) => {
  const { data } = await api.post(
    "/connections/block",
    { userId }
  );

  return data;
};

// UNBLOCK USER

export const unblockUser = async (userId) => {
  const { data } = await api.post(
    "/connections/unblock",
    { userId }
  );

  return data;
};