import Connection from "../models/Connection.js";
import User from "../models/User.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

export const generatePairKey = (firstId, secondId) =>
  [String(firstId), String(secondId)]
    .sort()
    .join(":");

const ensureDifferentUsers = (userId, targetId) => {
  if (String(userId) === String(targetId)) {
    throw createError(
      "You cannot connect with yourself.",
      400
    );
  }
};

const ensureVerifiedUser = async (userId) => {
  const exists = await User.exists({
    _id: userId,
    isEmailVerified: true,
  });

  if (!exists) {
    throw createError("User not found.", 404);
  }
};

// FIND CONNECTION

export const findConnection = async (
  userId,
  targetId
) => {
  return Connection.findOne({
    pairKey: generatePairKey(userId, targetId),
  });
};

// CHECK ACCEPTED CONNECTION

export const areConnected = async (
  userId,
  targetId
) => {
  const connection = await Connection.exists({
    pairKey: generatePairKey(userId, targetId),
    status: "accepted",
    blockedBy: { $size: 0 },
  });

  return Boolean(connection);
};

// ENFORCE CONNECTION PERMISSION

export const requireConnection = async (
  userId,
  targetId
) => {
  const connected = await areConnected(
    userId,
    targetId
  );

  if (!connected) {
    throw createError(
      "An accepted connection is required.",
      403
    );
  }
};

// CHECK BLOCK STATUS

export const isBlocked = async (
  userId,
  targetId
) => {
  const connection = await Connection.exists({
    pairKey: generatePairKey(userId, targetId),
    $or: [
      { status: "blocked" },
      { "blockedBy.0": { $exists: true } },
    ],
  });

  return Boolean(connection);
};

// SEND CONNECTION REQUEST

export const sendConnectionRequest = async (
  userId,
  targetId
) => {
  ensureDifferentUsers(userId, targetId);

  await ensureVerifiedUser(targetId);

  const pairKey = generatePairKey(
    userId,
    targetId
  );

  const existing = await Connection.findOne({
    pairKey,
  });

  if (!existing) {
    try {
      return await Connection.create({
        pairKey,
        requester: userId,
        recipient: targetId,
        status: "pending",
        blockedBy: [],
      });
    } catch (error) {
      if (error.code === 11000) {
        throw createError(
          "Connection status changed. Please refresh.",
          409
        );
      }

      throw error;
    }
  }

  if (
    existing.status === "blocked" ||
    existing.blockedBy.length > 0
  ) {
    throw createError(
      "Connection request unavailable.",
      403
    );
  }

  if (existing.status === "accepted") {
    throw createError(
      "You are already connected.",
      409
    );
  }

  if (existing.status === "pending") {
    throw createError(
      "A connection request already exists.",
      409
    );
  }

  // Prevent repeated requests immediately
  // after rejection or cancellation.

  const cooldown = 24 * 60 * 60 * 1000;

  if (
    existing.respondedAt &&
    Date.now() -
      existing.respondedAt.getTime() <
      cooldown
  ) {
    throw createError(
      "Please wait before sending another request.",
      429
    );
  }

  const updated =
    await Connection.findOneAndUpdate(
      {
        _id: existing._id,
        status: {
          $in: [
            "declined",
            "cancelled",
            "removed",
          ],
        },
        blockedBy: { $size: 0 },
        updatedAt: existing.updatedAt,
      },
      {
        $set: {
          requester: userId,
          recipient: targetId,
          status: "pending",
          acceptedAt: null,
          respondedAt: null,
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

  if (!updated) {
    throw createError(
      "Connection status changed. Please refresh.",
      409
    );
  }

  return updated;
};

// ACCEPT CONNECTION REQUEST

export const acceptConnectionRequest = async (
  userId,
  connectionId
) => {
  const now = new Date();

  const connection =
    await Connection.findOneAndUpdate(
      {
        _id: connectionId,
        recipient: userId,
        status: "pending",
        blockedBy: { $size: 0 },
      },
      {
        $set: {
          status: "accepted",
          acceptedAt: now,
          respondedAt: now,
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

  if (!connection) {
    throw createError(
      "Connection request not found.",
      404
    );
  }

  return connection;
};

// DECLINE CONNECTION REQUEST

export const declineConnectionRequest = async (
  userId,
  connectionId
) => {
  const connection =
    await Connection.findOneAndUpdate(
      {
        _id: connectionId,
        recipient: userId,
        status: "pending",
        blockedBy: { $size: 0 },
      },
      {
        $set: {
          status: "declined",
          respondedAt: new Date(),
          acceptedAt: null,
        },
      },
      { new: true }
    );

  if (!connection) {
    throw createError(
      "Connection request not found.",
      404
    );
  }

  return connection;
};

// CANCEL SENT REQUEST

export const cancelConnectionRequest = async (
  userId,
  connectionId
) => {
  const connection =
    await Connection.findOneAndUpdate(
      {
        _id: connectionId,
        requester: userId,
        status: "pending",
        blockedBy: { $size: 0 },
      },
      {
        $set: {
          status: "cancelled",
          respondedAt: new Date(),
          acceptedAt: null,
        },
      },
      { new: true }
    );

  if (!connection) {
    throw createError(
      "Connection request not found.",
      404
    );
  }

  return connection;
};

// REMOVE CONNECTION

export const removeConnection = async (
  userId,
  targetId
) => {
  ensureDifferentUsers(userId, targetId);

  const connection =
    await Connection.findOneAndUpdate(
      {
        pairKey: generatePairKey(
          userId,
          targetId
        ),
        status: "accepted",
        blockedBy: { $size: 0 },
      },
      {
        $set: {
          status: "removed",
          acceptedAt: null,
          respondedAt: new Date(),
        },
      },
      { new: true }
    );

  if (!connection) {
    throw createError(
      "Connection not found.",
      404
    );
  }

  return connection;
};

// BLOCK USER

export const blockUser = async (
  userId,
  targetId
) => {
  ensureDifferentUsers(userId, targetId);

  await ensureVerifiedUser(targetId);

  const pairKey = generatePairKey(
    userId,
    targetId
  );

  const update = {
    $set: {
      status: "blocked",
      acceptedAt: null,
      respondedAt: new Date(),
    },

    $addToSet: {
      blockedBy: userId,
    },

    $setOnInsert: {
      pairKey,
      requester: userId,
      recipient: targetId,
    },
  };

  try {
    return await Connection.findOneAndUpdate(
      { pairKey },
      update,
      {
        upsert: true,
        new: true,
        runValidators: true,
      }
    );
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }

    return Connection.findOneAndUpdate(
      { pairKey },
      update,
      {
        new: true,
        runValidators: true,
      }
    );
  }
};

// UNBLOCK USER

export const unblockUser = async (
  userId,
  targetId
) => {
  ensureDifferentUsers(userId, targetId);

  const connection =
    await Connection.findOneAndUpdate(
      {
        pairKey: generatePairKey(
          userId,
          targetId
        ),
        status: "blocked",
        blockedBy: userId,
      },
      [
        {
          $set: {
            blockedBy: {
              $filter: {
                input: "$blockedBy",
                as: "blockedUser",
                cond: {
                  $ne: [
                    "$$blockedUser",
                    new Connection.base.Types.ObjectId(
                      String(userId)
                    ),
                  ],
                },
              },
            },
          },
        },
        {
          $set: {
            status: {
              $cond: [
                {
                  $gt: [
                    { $size: "$blockedBy" },
                    0,
                  ],
                },
                "blocked",
                "removed",
              ],
            },

            acceptedAt: null,
            respondedAt: "$$NOW",
            updatedAt: "$$NOW",
          },
        },
      ],
      { new: true }
    );

  if (!connection) {
    throw createError(
      "Blocked user not found.",
      404
    );
  }

  return connection;
};

// GET ACCEPTED CONNECTION IDS

export const getConnectedUserIds = async (
  userId
) => {
  const connections = await Connection.find({
    status: "accepted",
    blockedBy: { $size: 0 },

    $or: [
      { requester: userId },
      { recipient: userId },
    ],
  })
    .select("requester recipient")
    .lean();

  return connections.map((connection) =>
    String(connection.requester) ===
    String(userId)
      ? String(connection.recipient)
      : String(connection.requester)
  );
};

// GET CONNECTIONS

export const getConnections = async (userId) => {
  return Connection.find({
    status: "accepted",
    blockedBy: { $size: 0 },

    $or: [
      { requester: userId },
      { recipient: userId },
    ],
  })
    .populate(
      "requester",
      "name username avatar"
    )
    .populate(
      "recipient",
      "name username avatar"
    )
    .sort({ acceptedAt: -1 });
};

// GET INCOMING REQUESTS

export const getIncomingRequests = async (
  userId
) => {
  return Connection.find({
    recipient: userId,
    status: "pending",
    blockedBy: { $size: 0 },
  })
    .populate(
      "requester",
      "name username avatar"
    )
    .sort({ updatedAt: -1 });
};

// GET OUTGOING REQUESTS

export const getOutgoingRequests = async (
  userId
) => {
  return Connection.find({
    requester: userId,
    status: "pending",
    blockedBy: { $size: 0 },
  })
    .populate(
      "recipient",
      "name username avatar"
    )
    .sort({ updatedAt: -1 });
};

// GET USERS BLOCKED BY CURRENT USER

export const getBlockedUsers = async (
  userId
) => {
  const connections = await Connection.find({
    status: "blocked",
    blockedBy: userId,
  })
    .populate(
      "requester",
      "name username avatar"
    )
    .populate(
      "recipient",
      "name username avatar"
    )
    .sort({ updatedAt: -1 });

  return connections
    .map((connection) => {
      if (
        !connection.requester ||
        !connection.recipient
      ) {
        return null;
      }

      return String(connection.requester._id) ===
        String(userId)
        ? connection.recipient
        : connection.requester;
    })
    .filter(Boolean);
};