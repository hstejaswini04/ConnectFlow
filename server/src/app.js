
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";

import { rateLimit } from "express-rate-limit";

import authRoutes from "./routes/auth.routes.js";
import userRoutes from "./routes/user.routes.js";
import conversationRoutes from "./routes/conversation.routes.js";
import messageRoutes from "./routes/message.routes.js";
import connectionRoutes from "./routes/connection.routes.js";
import profileRoutes from "./routes/profile.routes.js";
import inviteRoutes from "./routes/invite.routes.js";
import reactionRoutes from "./routes/reaction.routes.js";
import attachmentRoutes from "./routes/attachment.routes.js";

const app = express();

// SECURITY MIDDLEWARE

app.disable("x-powered-by");

app.use(helmet());

app.use(
  cors({
    origin:
      process.env.CLIENT_URL ||
      "http://localhost:5173",

    credentials: true,

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-CSRF-Token",
    ],
  })
);

// REQUEST BODY PARSING

app.use(express.json({ limit: "100kb" }));

app.use(
  express.urlencoded({
    extended: true,
    limit: "100kb",
  })
);

app.use(cookieParser());

// PREVENT API RESPONSE CACHING

app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

// GLOBAL API RATE LIMIT

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-7",
  legacyHeaders: false,

  message: {
    success: false,
    message: "Too many requests. Try again later.",
  },
});

app.use("/api", apiLimiter);

// ROOT ENDPOINT

app.get("/", (req, res) => {
  res.json({
    success: true,
    application: "ConnectFlow",
    message: "ConnectFlow API is running.",
  });
});

// HEALTH CHECK

app.get("/api/health", (req, res) => {
  const connected =
    mongoose.connection.readyState === 1;

  res.status(connected ? 200 : 503).json({
    success: connected,
    application: "ConnectFlow",
    server: "running",
    database: connected
      ? "connected"
      : "disconnected",
  });
});

// API ROUTES

app.use("/api/auth", authRoutes);

app.use("/api/users", userRoutes);

app.use("/api/connections", connectionRoutes);

app.use("/api/conversations", conversationRoutes);

app.use("/api/messages", messageRoutes);

app.use("/api/profile", profileRoutes);

app.use("/api/invites", inviteRoutes);

app.use("/api/reactions", reactionRoutes);

app.use("/api/attachments", attachmentRoutes);

// 404 HANDLER

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found.",
  });
});

// GLOBAL ERROR HANDLER

app.use((err, req, res, next) => {
  const status =
    err.statusCode || err.status || 500;

  if (status >= 500) {
    console.error(
      "Server error:",
      err.name
    );
  }

  res.status(status).json({
    success: false,

    message:
      status >= 500
        ? "Internal server error."
        : err.message,
  });
});

export default app;
