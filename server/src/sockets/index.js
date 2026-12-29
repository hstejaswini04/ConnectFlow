import { Server } from "socket.io";

import {
  socketAuth,
  requireActiveSocket,
} from "./socketAuth.js";

import {
  registerMessageEvents,
} from "./message.socket.js";

import {
  registerPresenceEvents,
} from "./presence.socket.js";

import {
  registerTypingEvents,
} from "./typing.socket.js";

import {
  registerReceiptEvents,
} from "./receipt.socket.js";

let io;

export const initializeSocket = (httpServer) => {
  const allowedOrigin =
    process.env.CLIENT_URL ||
    "http://localhost:5173";

  io = new Server(httpServer, {
    cors: {
      origin: allowedOrigin,
      methods: ["GET", "POST"],
      credentials: true,
    },

    allowRequest: (req, callback) => {
      const origin = req.headers.origin;

      callback(
        null,
        !origin || origin === allowedOrigin
      );
    },

    maxHttpBufferSize: 100 * 1024,

    pingTimeout: 20000,
    pingInterval: 25000,
  });

  io.use(socketAuth);

  io.on("connection", (socket) => {
    const { userId, sessionId, expiresAt } =
      socket.data.auth;

    socket.join(`user:${userId}`);
    socket.join(`session:${sessionId}`);

    console.log("Socket connected:", userId);

    const expiryTimer = setTimeout(() => {
      socket.disconnect(true);
    }, Math.max(0, expiresAt - Date.now()));

    const sessionTimer = setInterval(async () => {
      try {
        await requireActiveSocket(socket);
      } catch {
        // Invalid sessions are disconnected.
      }
    }, 15000);

    let eventCount = 0;
    let windowStarted = Date.now();

    socket.use((_packet, next) => {
      const now = Date.now();

      if (now - windowStarted >= 10000) {
        eventCount = 0;
        windowStarted = now;
      }

      eventCount++;

      if (eventCount > 60) {
        socket.disconnect(true);

        return next(
          new Error("Too many socket events")
        );
      }

      next();
    });

    socket.on("error", () => {
      // Avoid logging sensitive event data.
    });

    registerMessageEvents(io, socket);
    registerPresenceEvents(io, socket);
    registerTypingEvents(io, socket);
    registerReceiptEvents(io, socket);

    socket.emit("socket:ready", {
      success: true,
      userId,
    });

    socket.on("disconnect", () => {
      clearTimeout(expiryTimer);
      clearInterval(sessionTimer);

      console.log("Socket disconnected:", userId);
    });
  });

  console.log("Socket.IO initialized successfully");
  console.log("Presence tracking enabled");
  console.log("Typing indicators enabled");
  console.log("Message receipts enabled");

  return io;
};

export const getIO = () => {
  if (!io) {
    throw new Error("Socket.IO not initialized");
  }

  return io;
};