import mongoose from "mongoose";

const connectionSchema = new mongoose.Schema(
  {
    pairKey: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
    },

    requester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    status: {
      type: String,
      enum: [
        "pending",
        "accepted",
        "declined",
        "cancelled",
        "removed",
        "blocked",
      ],
      default: "pending",
      required: true,
    },

    blockedBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    acceptedAt: {
      type: Date,
      default: null,
    },

    respondedAt: {
      type: Date,
      default: null,
    },
  },

  {
    timestamps: true,

    toJSON: {
      transform: (_doc, ret) => {
        delete ret.pairKey;
        delete ret.__v;

        return ret;
      },
    },
  }
);

connectionSchema.index({
  requester: 1,
  status: 1,
});

connectionSchema.index({
  recipient: 1,
  status: 1,
});

connectionSchema.pre("validate", function () {
  if (!this.requester || !this.recipient) {
    return;
  }

  const requester = this.requester.toString();
  const recipient = this.recipient.toString();

  if (requester === recipient) {
    this.invalidate(
      "recipient",
      "You cannot connect with yourself."
    );
  }

  const expectedKey = [requester, recipient]
    .sort()
    .join(":");

  if (this.pairKey !== expectedKey) {
    this.invalidate(
      "pairKey",
      "Invalid connection pair."
    );
  }
});

const Connection = mongoose.model(
  "Connection",
  connectionSchema
);

export default Connection;