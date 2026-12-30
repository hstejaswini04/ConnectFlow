import mongoose from "mongoose";

const memberSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    role: {
      type: String,
      enum: ["admin", "member"],
      default: "member",
    },

    joinedAt: {
      type: Date,
      default: Date.now,
    },

    lastReadAt: {
      type: Date,
      default: null,
    },

    pinnedAt: {
      type: Date,
      default: null,
    },

    muted: {
      type: Boolean,
      default: false,
    },

    clearedAt: {
      type: Date,
      default: null,
    },

    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    _id: false,
  }
);

const pinnedMessageSchema = new mongoose.Schema(
  {
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      required: true,
    },

    pinnedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    pinnedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    _id: false,
  }
);

const conversationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["private", "group"],
      required: true,
    },

    name: {
      type: String,
      trim: true,
      maxlength: 80,
      required: function () {
        return this.type === "group";
      },
    },

    avatar: {
      type: String,
      default: "",
    },

    members: {
      type: [memberSchema],
      required: true,

      validate: {
        validator: function (members) {
          const ids = members.map((member) =>
            member.userId.toString()
          );

          const uniqueIds = new Set(ids);

          if (uniqueIds.size !== ids.length) {
            return false;
          }

          if (this.type === "private") {
            return members.length === 2;
          }

          return (
            members.length >= 3 &&
            members.length <= 50
          );
        },

        message: "Invalid conversation members",
      },
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    privateKey: {
      type: String,
      required: function () {
        return this.type === "private";
      },
      immutable: true,
    },

    pinnedMessages: {
      type: [pinnedMessageSchema],
      default: [],

      validate: {
        validator: function (pins) {
          if (!Array.isArray(pins) || pins.length > 5) {
            return false;
          }

          const ids = pins.map(
            (pin) => String(pin.messageId)
          );

          return new Set(ids).size === ids.length;
        },

        message: "Invalid pinned message list.",
      },
    },

    lastMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },

    lastMessageAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,

    toJSON: {
      transform: (_doc, ret) => {
        delete ret.privateKey;
        delete ret.pinnedMessages;
        delete ret.__v;

        if (Array.isArray(ret.members)) {
          ret.members.forEach((member) => {
            delete member.clearedAt;
            delete member.pinnedAt;
            delete member.deletedAt;
          });
        }

        return ret;
      },
    },
  }
);

conversationSchema.index({
  "members.userId": 1,
  lastMessageAt: -1,
});

conversationSchema.index(
  { privateKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      type: "private",
    },
  }
);

const Conversation = mongoose.model(
  "Conversation",
  conversationSchema
);

export default Conversation;