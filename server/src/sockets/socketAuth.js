import User from "../models/User.js";
import Session from "../models/Session.js";

import {
  verifyAccessToken,
} from "../utils/tokens.js";

const verifySocketSession = async (socket) => {
  const token = socket.handshake.auth?.token;

  if (!token || typeof token !== "string") {
    throw new Error("Unauthorized");
  }

  const payload = verifyAccessToken(token);

  const session = await Session.findOne({
    _id: payload.sid,
    userId: payload.sub,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (!session) {
    throw new Error("Unauthorized");
  }

  const user = await User.findOne({
    _id: payload.sub,
    isEmailVerified: true,
  }).select("name username avatar");

  if (!user) {
    throw new Error("Unauthorized");
  }

  return {
    userId: user._id.toString(),
    sessionId: session._id.toString(),
    expiresAt: payload.exp * 1000,
    user: user.toJSON(),
  };
};

export const socketAuth = async (
  socket,
  next
) => {
  try {
    socket.data.auth =
      await verifySocketSession(socket);

    next();

  } catch {
    next(new Error("Unauthorized"));
  }
};

export const requireActiveSocket = async (
  socket
) => {
  try {
    const auth =
      await verifySocketSession(socket);

    socket.data.auth = auth;

    return auth;

  } catch {
    socket.disconnect(true);

    throw new Error(
      "Authentication expired"
    );
  }
};