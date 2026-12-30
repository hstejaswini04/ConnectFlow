import {
  getPinnedMessages,
  setMessagePin,
} from "../services/messagePin.service.js";

import {
  requireConversationMembership,
} from "../services/chatPermission.service.js";

import { getIO } from "../sockets/index.js";

export const listMessagePins = async (
  req,
  res,
  next
) => {
  try {
    const pins = await getPinnedMessages(
      req.params.conversationId,
      req.user._id
    );

    return res.json({
      success: true,
      pins,
    });
  } catch (error) {
    next(error);
  }
};

export const updateMessagePin = async (
  req,
  res,
  next
) => {
  try {
    const { conversationId, messageId } = req.params;

    if (
      !req.body ||
      typeof req.body.pinned !== "boolean" ||
      Object.keys(req.body).length !== 1
    ) {
      return res.status(400).json({
        success: false,
        message: "A boolean pinned value is required.",
      });
    }

    const pins = await setMessagePin(
      conversationId,
      messageId,
      req.user._id,
      req.body.pinned
    );

    try {
      const conversation =
        await requireConversationMembership(
          conversationId,
          req.user._id
        );

      const io = getIO();

      for (const member of conversation.members) {
        io.to(`user:${String(member.userId)}`)
          .emit("message:pins-updated", {
            conversationId,
          });
      }
    } catch (error) {
      console.error(
        "Message pin synchronization failed:",
        error.name
      );
    }

    return res.json({
      success: true,
      pins,
    });
  } catch (error) {
    next(error);
  }
};