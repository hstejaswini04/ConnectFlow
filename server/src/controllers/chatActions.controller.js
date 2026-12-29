import {
  clearConversation,
  deleteConversation,
  reopenConversation,
} from "../services/conversation.service.js";

import {
  objectIdSchema,
} from "../validators/chat.validator.js";

import {
  getIO,
} from "../sockets/index.js";

const performAction = (action, event) =>
  async (req, res, next) => {
    try {
      const result = objectIdSchema.safeParse(
        req.params.conversationId
      );

      if (!result.success) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation ID.",
        });
      }

      const userId = String(req.user._id);

      const data = await action(
        result.data,
        userId
      );

      try {
        getIO()
          .to(`user:${userId}`)
          .emit(event, {
            conversationId: result.data,
            ...data,
          });
      } catch (error) {
        console.error(
          "Chat synchronization failed:",
          error.name
        );
      }

      return res.json({
        success: true,
        ...data,
      });
    } catch (error) {
      next(error);
    }
  };

export const clearChat = performAction(
  clearConversation,
  "conversation:cleared"
);

export const deleteChat = performAction(
  deleteConversation,
  "conversation:deleted"
);

export const reopenChat = performAction(
  reopenConversation,
  "conversation:reopened"
);