
import mongoose from "mongoose";

export const ALLOWED_REACTIONS = Object.freeze([
  "❤️",
  "👍",
  "👎",
  "😂",
  "😮",
  "😢",
  "😡",
  "🙏",
  "🔥",
  "🎉",
  "😍",
  "🥰",
  "👏",
  "💯",
  "🤔",
  "💀",
  "😭",
  "✨",
  "🫶",
  "😊",
  "🤣",
  "🤩",
  "💜",
  "💙",
  "💚",
]);

const messageReactionSchema = new mongoose.Schema(
  {
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      required: true,
      immutable: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    emoji: {
      type: String,
      required: true,
      enum: ALLOWED_REACTIONS,
      maxlength: 16,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// ONE REACTION PER USER PER MESSAGE

messageReactionSchema.index(
  {
    messageId: 1,
    userId: 1,
  },
  {
    unique: true,
  }
);

// EXPORT MODEL

const MessageReaction =
  mongoose.models.MessageReaction ||
  mongoose.model(
    "MessageReaction",
    messageReactionSchema
  );

export default MessageReaction;
