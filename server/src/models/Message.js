import mongoose from "mongoose";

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
        return !this.deletedAt;
      },
      trim: true,
      maxlength: 4000,
      default: "",
    },

    type: {
      type: String,
      enum: ["text"],
      default: "text",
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
        }

        if (
          ret.replyTo &&
          typeof ret.replyTo === "object" &&
          ret.replyTo.deletedAt
        ) {
          ret.replyTo.content = "";
        }

        return ret;
      },
    },
  }
);

messageSchema.index({
  conversationId: 1,
  createdAt: -1,
  _id: -1,
});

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