import User from "../models/User.js";

import {
  requireActiveSocket,
} from "./socketAuth.js";

import {
  getConnectedUserIds,
} from "../services/connection.service.js";

const onlineUsers = new Map();

// CHECK WHETHER A USER IS ONLINE

export const isUserOnline = (userId) => {
  const sockets = onlineUsers.get(
    String(userId)
  );

  return Boolean(sockets?.size);
};

// INTERNAL ONLINE USER IDS

export const getOnlineUserIds = () => {
  return [...onlineUsers.keys()];
};

// NOTIFY ACCEPTED CONNECTIONS ONLY

const broadcastPresence = async (
  io,
  userId,
  isOnline,
  lastSeen = null
) => {
  const connectedIds =
    await getConnectedUserIds(userId);

  const payload = {
    userId: String(userId),
    isOnline,
    lastSeen,
  };

  for (const connectedId of connectedIds) {
    io.to(`user:${connectedId}`).emit(
      "presence:update",
      payload
    );
  }
};

// REGISTER PRESENCE EVENTS

export const registerPresenceEvents = (
  io,
  socket
) => {
  const userId = String(
    socket.data.auth.userId
  );

  const wasOnline = isUserOnline(userId);

  if (!onlineUsers.has(userId)) {
    onlineUsers.set(userId, new Set());
  }

  onlineUsers.get(userId).add(socket.id);

  // Broadcast only when the first
  // device or browser tab connects.

  if (!wasOnline) {
    broadcastPresence(
      io,
      userId,
      true,
      null
    ).catch((error) => {
      console.error(
        "Presence update failed:",
        error.name
      );
    });
  }

  // RETURN ONLINE CONNECTIONS ONLY

  socket.on(
    "presence:list",
    async (payload, callback) => {
      const ack =
        typeof payload === "function"
          ? payload
          : typeof callback === "function"
            ? callback
            : () => {};

      try {
        await requireActiveSocket(socket);

        const connectedIds =
          await getConnectedUserIds(userId);

        const visibleOnlineUsers =
          connectedIds.filter((id) =>
            isUserOnline(id)
          );

        return ack({
          success: true,
          onlineUsers: visibleOnlineUsers,
        });
      } catch {
        return ack({
          success: false,
          message:
            "Unable to retrieve online connections.",
          onlineUsers: [],
        });
      }
    }
  );

  // HANDLE DISCONNECTION

  socket.on("disconnect", async () => {
    const sockets = onlineUsers.get(userId);

    if (!sockets) return;

    sockets.delete(socket.id);

    // Keep the user online if another
    // device or browser tab is connected.

    if (sockets.size > 0) return;

    onlineUsers.delete(userId);

    const lastSeen = new Date();

    try {
      await User.updateOne(
        { _id: userId },
        {
          $max: {
            lastSeen,
          },
        }
      );

      if (isUserOnline(userId)) return;

      await broadcastPresence(
        io,
        userId,
        false,
        lastSeen
      );
    } catch (error) {
      console.error(
        "Presence disconnect failed:",
        error.name
      );
    }
  });
};