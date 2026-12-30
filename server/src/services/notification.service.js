
const VALID_TYPES = new Set([
  "request",
  "accepted",
  "group",
]);

const isValidId = (value) =>
  /^[a-f0-9]{24}$/i.test(String(value || ""));

export const publishNotification = ({
  io,
  recipientId,
  actorId,
  eventId,
  type,
  conversationId = null,
  connectionId = null,
}) => {
  if (
    !io ||
    !isValidId(recipientId) ||
    !isValidId(actorId) ||
    String(recipientId) === String(actorId) ||
    !VALID_TYPES.has(type) ||
    !eventId
  ) {
    return false;
  }

  if (
    type === "group" &&
    !isValidId(conversationId)
  ) {
    return false;
  }

  if (
    type !== "group" &&
    !isValidId(connectionId)
  ) {
    return false;
  }

  const templates = {
    request: {
      title: "Connection request",
      message: "Someone wants to connect with you.",
      actionLabel: "View request",
    },

    accepted: {
      title: "Request accepted",
      message: "Your connection request was accepted.",
      actionLabel: "View contacts",
    },

    group: {
      title: "New group",
      message: "You have been added to a group.",
      actionLabel: "Open group",
    },
  };

  const notification = {
    id: `${type}:${String(eventId)}`,

    type,

    ...templates[type],

    conversationId: conversationId
      ? String(conversationId)
      : null,

    connectionId: connectionId
      ? String(connectionId)
      : null,

    createdAt: new Date().toISOString(),
  };

  io.to(`user:${String(recipientId)}`).emit(
    "notification:new",
    notification
  );

  return true;
};
