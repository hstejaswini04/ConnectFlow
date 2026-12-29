import jwt from "jsonwebtoken";
import crypto from "node:crypto";

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 64) {
    throw new Error("JWT_SECRET is missing or too short");
  }

  return secret;
};

export const generateAccessToken = (userId, sessionId) => {
  return jwt.sign(
    {
      sub: userId.toString(),
      sid: sessionId.toString(),
      type: "access",
    },
    getJwtSecret(),
    {
      algorithm: "HS256",
      expiresIn: process.env.JWT_EXPIRES_IN || "15m",
      issuer: "connectflow",
      audience: "connectflow-client",
    }
  );
};

export const verifyAccessToken = (token) => {
  const payload = jwt.verify(token, getJwtSecret(), {
    algorithms: ["HS256"],
    issuer: "connectflow",
    audience: "connectflow-client",
  });

  if (payload.type !== "access" || !payload.sub || !payload.sid) {
    throw new Error("Invalid access token");
  }

  return payload;
};

export const generateRefreshToken = () => {
  return crypto.randomBytes(64).toString("hex");
};

export const hashToken = (token) => {
  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");
};

export const getRefreshExpiry = () => {
  const days = Number(process.env.REFRESH_TOKEN_DAYS || 7);

  if (!Number.isFinite(days) || days <= 0) {
    throw new Error("Invalid refresh token duration");
  }

  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
};