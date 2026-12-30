
import {
  setReaction,
  removeReaction,
  getMessageReactions,
} from "../services/reaction.service.js";

import {
  broadcastReactionUpdate,
} from "../sockets/reaction.socket.js";

const getUserId = (req) => {
  const id =
    req.user?._id ||
    req.user?.id;

  return id ? String(id) : null;
};

const handleError = (error, res) => {
  const status =
    error.statusCode ||
    error.status;

  // Avoid revealing whether inaccessible messages exist.

  if (status === 403 || status === 404) {
    return res.status(404).json({
      success: false,
      message: "Message unavailable.",
    });
  }

  if ([400, 401, 429].includes(status)) {
    return res.status(status).json({
      success: false,
      message: error.message,
    });
  }

  console.error(
    "Reaction operation failed:",
    error.name
  );

  return res.status(500).json({
    success: false,
    message: "Unable to process reaction.",
  });
};

// ADD OR UPDATE REACTION

export const updateMessageReaction = async (
  req,
  res
) => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const result = await setReaction({
      messageId: req.params.messageId,
      userId,
      emoji: req.body?.emoji,
    });

    res.status(200).json({
      success: true,
      reaction: result,
    });

    // Broadcast independently of the HTTP response.

    void broadcastReactionUpdate(result);
  } catch (error) {
    return handleError(error, res);
  }
};

// REMOVE OWN REACTION

export const deleteMessageReaction = async (
  req,
  res
) => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const result = await removeReaction({
      messageId: req.params.messageId,
      userId,
    });

    res.status(200).json({
      success: true,
      reaction: result,
    });

    void broadcastReactionUpdate(result);
  } catch (error) {
    return handleError(error, res);
  }
};

// RETRIEVE MESSAGE REACTIONS

export const listMessageReactions = async (
  req,
  res
) => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const reactions = await getMessageReactions({
      messageId: req.params.messageId,
      userId,
    });

    return res.status(200).json({
      success: true,
      reactions,
    });
  } catch (error) {
    return handleError(error, res);
  }
};
