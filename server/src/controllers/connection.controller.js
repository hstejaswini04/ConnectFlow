import * as connectionService from "../services/connection.service.js";

// GET AUTHENTICATED USER ID

const getUserId = (req) => {
  return String(req.user._id);
};

// SAFE PUBLIC PROFILE

const safeProfile = (user) => {
  if (!user) return null;

  return {
    _id: user._id,
    name: user.name,
    username: user.username,
    avatar: user.avatar || "",
  };
};

// REAL-TIME CONNECTION NOTIFICATIONS

const notifyConnectionChange = async (connection) => {
  try {
    const { getIO } = await import("../sockets/index.js");

    const io = getIO();

    const requesterId = String(
      connection.requester?._id ||
        connection.requester
    );

    const recipientId = String(
      connection.recipient?._id ||
        connection.recipient
    );

    // Notify both users without revealing
    // the reason for the connection change.

    io.to([
      `user:${requesterId}`,
      `user:${recipientId}`,
    ]).emit("connection:update", {});
  } catch (error) {
    console.error(
      "Connection notification failed:",
      error.name
    );
  }
};

// COMMON CONNECTION ACTION HANDLER

const performAction = (
  action,
  field,
  message
) => {
  return async (req, res, next) => {
    try {
      const userId = getUserId(req);

      const targetId = req.body[field];

      const connection = await action(
        userId,
        targetId
      );

      await notifyConnectionChange(connection);

      return res.status(200).json({
        success: true,
        message,
      });
    } catch (error) {
      next(error);
    }
  };
};

// SEND CONNECTION REQUEST

export const sendRequest = performAction(
  connectionService.sendConnectionRequest,
  "userId",
  "Connection request sent successfully."
);

// ACCEPT CONNECTION REQUEST

export const acceptRequest = performAction(
  connectionService.acceptConnectionRequest,
  "connectionId",
  "Connection request accepted."
);

// DECLINE CONNECTION REQUEST

export const declineRequest = performAction(
  connectionService.declineConnectionRequest,
  "connectionId",
  "Connection request declined."
);

// CANCEL CONNECTION REQUEST

export const cancelRequest = performAction(
  connectionService.cancelConnectionRequest,
  "connectionId",
  "Connection request cancelled."
);

// REMOVE CONNECTION

export const remove = performAction(
  connectionService.removeConnection,
  "userId",
  "Connection removed successfully."
);

// BLOCK USER

export const block = performAction(
  connectionService.blockUser,
  "userId",
  "User blocked successfully."
);

// UNBLOCK USER

export const unblock = performAction(
  connectionService.unblockUser,
  "userId",
  "User unblocked successfully."
);

// GET ACCEPTED CONNECTIONS

export const listConnections = async (
  req,
  res,
  next
) => {
  try {
    const userId = getUserId(req);

    const connections =
      await connectionService.getConnections(
        userId
      );

    const users = connections
      .map((connection) => {
        const requesterId = String(
          connection.requester?._id ||
            connection.requester
        );

        const otherUser =
          requesterId === userId
            ? connection.recipient
            : connection.requester;

        return safeProfile(otherUser);
      })
      .filter(Boolean);

    return res.status(200).json({
      success: true,
      users,
    });
  } catch (error) {
    next(error);
  }
};

// GET INCOMING CONNECTION REQUESTS

export const listIncoming = async (
  req,
  res,
  next
) => {
  try {
    const userId = getUserId(req);

    const connections =
      await connectionService.getIncomingRequests(
        userId
      );

    const requests = connections
      .filter(
        (connection) => connection.requester
      )
      .map((connection) => ({
        _id: connection._id,

        user: safeProfile(
          connection.requester
        ),

        createdAt:
          connection.updatedAt ||
          connection.createdAt,
      }));

    return res.status(200).json({
      success: true,
      requests,
    });
  } catch (error) {
    next(error);
  }
};

// GET OUTGOING CONNECTION REQUESTS

export const listOutgoing = async (
  req,
  res,
  next
) => {
  try {
    const userId = getUserId(req);

    const connections =
      await connectionService.getOutgoingRequests(
        userId
      );

    const requests = connections
      .filter(
        (connection) => connection.recipient
      )
      .map((connection) => ({
        _id: connection._id,

        user: safeProfile(
          connection.recipient
        ),

        createdAt:
          connection.updatedAt ||
          connection.createdAt,
      }));

    return res.status(200).json({
      success: true,
      requests,
    });
  } catch (error) {
    next(error);
  }
};

// GET BLOCKED USERS

export const listBlocked = async (
  req,
  res,
  next
) => {
  try {
    const userId = getUserId(req);

    const blockedUsers =
      await connectionService.getBlockedUsers(
        userId
      );

    const users = blockedUsers
      .map(safeProfile)
      .filter(Boolean);

    return res.status(200).json({
      success: true,
      users,
    });
  } catch (error) {
    next(error);
  }
};