import User from "../models/User.js";
import Session from "../models/Session.js";

import {
  verifyAccessToken,
} from "../utils/tokens.js";

export const protect = async (
  req,
  res,
  next
) => {
  try {
    const authorization =
      req.headers.authorization;

    if (
      !authorization ||
      !authorization.startsWith("Bearer ")
    ) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const token = authorization
      .slice(7)
      .trim();

    let payload;

    try {
      payload = verifyAccessToken(token);
    } catch {
      return res.status(401).json({
        success: false,
        message:
          "Invalid or expired access token.",
      });
    }

    const session = await Session.findOne({
      _id: payload.sid,
      userId: payload.sub,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    });

    if (!session) {
      return res.status(401).json({
        success: false,
        message:
          "Session expired or revoked.",
      });
    }

    const user = await User.findById(
      payload.sub
    );

    if (!user || !user.isEmailVerified) {
      return res.status(401).json({
        success: false,
        message:
          "A verified account is required.",
      });
    }

    req.user = user;
    req.sessionId = session._id;

    next();

  } catch (error) {
    next(error);
  }
};

export const requireTrustedOrigin = (
  req,
  res,
  next
) => {
  const allowedOrigin =
    process.env.CLIENT_URL ||
    "http://localhost:5173";

  if (req.headers.origin !== allowedOrigin) {
    return res.status(403).json({
      success: false,
      message: "Untrusted request origin.",
    });
  }

  next();
};