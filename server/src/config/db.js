import mongoose from "mongoose";

import User from "../models/User.js";
import Session from "../models/Session.js";
import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import OTP from "../models/OTP.js";
import PendingRegistration from "../models/PendingRegistration.js";
import Connection from "../models/Connection.js";

const connectDB = async () => {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error("MONGODB_URI is missing");
  }

  const connection = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  console.log("MongoDB connected successfully");

  console.log(
    "Database:",
    connection.connection.name
  );

  await Promise.all([
    User.init(),
    Session.init(),
    Conversation.init(),
    Message.init(),
    OTP.init(),
    PendingRegistration.init(),
    Connection.init(),
  ]);

  console.log(
    "Database models and indexes initialized"
  );

  console.log("OTP storage initialized");

  console.log(
    "Pending registration storage initialized"
  );

  console.log(
    "Connection storage initialized"
  );

  return connection;
};

export default connectDB;