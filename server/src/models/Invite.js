
import mongoose from "mongoose";

const inviteSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      immutable: true,
    },

    tokenHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
      match: /^[a-f0-9]{64}$/,
    },

    expiresAt: {
      type: Date,
      required: true,
    },

    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,

    toJSON: {
      transform: (_document, result) => {
        delete result.tokenHash;
        delete result.__v;

        return result;
      },
    },
  }
);

inviteSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

const Invite =
  mongoose.models.Invite ||
  mongoose.model("Invite", inviteSchema);

export default Invite;
