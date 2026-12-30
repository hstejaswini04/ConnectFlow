
import mongoose from "mongoose";

const MAX_ATTACHMENTS = 5;

const receiptSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    at: {
      type: Date,
      default: Date.now,
    },
  },
  {
    _id: false,
  }
);

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
    },

    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    clientMessageId: {
      type: String,
      required: true,
      maxlength: 100,
    },

    content: {
      type: String,

      required: function () {
        return (
          !this.deletedAt &&
          this.type === "text"
        );
      },

      trim: true,
      maxlength: 4000,
      default: "",
    },

    type: {
      type: String,
      enum: ["text", "media"],
      default: "text",
    },

    attachments: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Attachment",
        },
      ],

      default: [],

      validate: {
        validator: function (ids) {
          if (!Array.isArray(ids)) {
            return false;
          }

          if (ids.length > MAX_ATTACHMENTS) {
            return false;
          }

          const uniqueIds = new Set(
            ids.map((id) => String(id))
          );

          return uniqueIds.size === ids.length;
        },

        message: "Invalid attachment list.",
      },
    },

    replyTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },

    deliveredTo: {
      type: [receiptSchema],
      default: [],
    },

    readBy: {
      type: [receiptSchema],
      default: [],
    },

    editedAt: {
      type: Date,
      default: null,
    },

    deletedAt: {
      type: Date,
      default: null,
    },

    hiddenFor: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      default: [],
    },
  },
  {
    timestamps: true,

    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        delete ret.hiddenFor;

        if (ret.deletedAt) {
          ret.content = "";
          ret.replyTo = null;
          ret.attachments = [];
        }

        if (
          ret.replyTo &&
          typeof ret.replyTo === "object" &&
          ret.replyTo.deletedAt
        ) {
          ret.replyTo.content = "";
          ret.replyTo.attachments = [];
        }

        return ret;
      },
    },
  }
);

// Validate text and media message structure.

messageSchema.pre("validate", function () {
  if (this.deletedAt) {
    return;
  }

  const hasContent =
    typeof this.content === "string" &&
    this.content.trim().length > 0;

  const hasAttachments =
    Array.isArray(this.attachments) &&
    this.attachments.length > 0;

  if (this.type === "text") {
    if (!hasContent) {
      this.invalidate(
        "content",
        "Text messages cannot be empty."
      );
    }

    if (hasAttachments) {
      this.invalidate(
        "attachments",
        "Text messages cannot contain attachments."
      );
    }
  }

  if (
    this.type === "media" &&
    !hasAttachments
  ) {
    this.invalidate(
      "attachments",
      "Media messages require an attachment."
    );
  }
});

// Efficient conversation history queries.

messageSchema.index({
  conversationId: 1,
  createdAt: -1,
  _id: -1,
});

// Prevent duplicate messages during retries.

messageSchema.index(
  {
    senderId: 1,
    clientMessageId: 1,
  },
  {
    unique: true,
  }
);

const Message = mongoose.model(
  "Message",
  messageSchema
);

export default Message;
