
import "dotenv/config";

import { createServer } from "node:http";
import mongoose from "mongoose";

import app from "./app.js";
import connectDB from "./config/db.js";

import {
  initializeSocket,
} from "./sockets/index.js";

import {
  startAttachmentCleanupWorker,
  stopAttachmentCleanupWorker,
} from "./workers/attachmentCleanup.worker.js";

const PORT = process.env.PORT || 5000;

const httpServer = createServer(app);

let io;

const startServer = async () => {
  try {
    if (
      !process.env.JWT_SECRET ||
      process.env.JWT_SECRET.length < 64
    ) {
      throw new Error("Invalid JWT_SECRET");
    }

    await connectDB();

    io = initializeSocket(httpServer);

    httpServer.listen(PORT, () => {
      console.log("----------------------------------");
      console.log("ConnectFlow Backend");
      console.log(`Server: http://localhost:${PORT}`);
      console.log(
        `Environment: ${process.env.NODE_ENV}`
      );
      console.log("REST API: Active");
      console.log("Socket.IO: Active");
      console.log("----------------------------------");

      startAttachmentCleanupWorker();
    });

  } catch (error) {
    stopAttachmentCleanupWorker();

    console.error("Startup failed:", error.name);
    process.exit(1);
  }
};

httpServer.on("error", (error) => {
  stopAttachmentCleanupWorker();

  console.error("Server error:", error.name);
  process.exit(1);
});

let shuttingDown = false;

const shutdown = async (signal) => {
  if (shuttingDown) return;

  shuttingDown = true;

  console.log(`${signal} received. Shutting down...`);

  stopAttachmentCleanupWorker();

  const forceExit = setTimeout(() => {
    process.exit(1);
  }, 10000);

  forceExit.unref();

  try {
    if (io) {
      await new Promise((resolve) => {
        io.close(resolve);
      });
    } else if (httpServer.listening) {
      await new Promise((resolve) => {
        httpServer.close(resolve);
      });
    }

    await mongoose.disconnect();

    clearTimeout(forceExit);

    console.log("Server stopped successfully");

    process.exit(0);

  } catch {
    process.exit(1);
  }
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

startServer();
