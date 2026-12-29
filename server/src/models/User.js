import mongoose from "mongoose";
import bcrypt from "bcrypt";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 50,
    },

    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 25,
      match: /^[a-z0-9_]+$/,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },

    passwordHash: {
      type: String,
      required: true,
      select: false,
    },

    isEmailVerified: {
      type: Boolean,
      default: false,
      index: true,
    },

    emailVerifiedAt: {
      type: Date,
      default: null,
    },

    avatar: {
      type: String,
      default: "",
    },

    bio: {
      type: String,
      trim: true,
      maxlength: 160,
      default: "",
    },

    lastSeen: {
      type: Date,
      default: null,
    },

    preferences: {
      theme: {
        type: String,
        enum: ["light", "dark", "system"],
        default: "dark",
      },

      accentColor: {
        type: String,
        default: "#38BFA9",
      },

      notifications: {
        type: Boolean,
        default: true,
      },
    },
  },

  {
    timestamps: true,

    toJSON: {
      transform: (_doc, ret) => {
        delete ret.passwordHash;
        delete ret.__v;

        return ret;
      },
    },
  }
);

userSchema.methods.comparePassword =
  async function (password) {
    return bcrypt.compare(
      password,
      this.passwordHash
    );
  };

const User = mongoose.model("User", userSchema);

export default User;