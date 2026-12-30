
import mongoose from "mongoose";

const attachmentSchema = new mongoose.Schema(
  {
    uploaderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      immutable: true,
    },

    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },

    category: {
      type: String,
      enum: ["image", "video", "document", "audio", "voice"],
      required: true,
    },

    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },

    mimeType: {
      type: String,
      required: true,
      maxlength: 150,
    },

    size: {
      type: Number,
      required: true,
      min: 1,
      max: 50 * 1024 * 1024,
    },

    storage: {
      publicId: {
        type: String,
        required: true,
        select: false,
      },

      resourceType: {
        type: String,
        enum: ["image", "video", "raw"],
        required: true,
      },

      deliveryType: {
        type: String,
        enum: ["authenticated"],
        default: "authenticated",
        required: true,
      },

      format: {
        type: String,
        maxlength: 30,
        default: null,
      },
    },

    width: {
      type: Number,
      min: 1,
      default: null,
    },

    height: {
      type: Number,
      min: 1,
      default: null,
    },

    duration: {
      type: Number,
      min: 0,
      default: null,
    },

    status: {
      type: String,
      enum: [
        "pending",
        "attached",
        "deleting",
        "deleted",
        "failed",
      ],
      default: "pending",
      index: true,
    },

    expiresAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,

    toJSON: {
      transform(_document, result) {
        delete result.storage;
        delete result.expiresAt;
        return result;
      },
    },
  }
);

attachmentSchema.index({
  conversationId: 1,
  createdAt: -1,
});

attachmentSchema.index({
  uploaderId: 1,
  status: 1,
  createdAt: -1,
});

attachmentSchema.index({
  messageId: 1,
});

attachmentSchema.index({
  status: 1,
  expiresAt: 1,
});

const Attachment =
  mongoose.models.Attachment ||
  mongoose.model("Attachment", attachmentSchema);

export default Attachment;
