import {
  saveMessage,
  getMessageHistory,
} from "../services/message.service.js";

import {
  objectIdSchema,
  messageHistorySchema,
} from "../validators/chat.validator.js";

// Send a message
export const sendMessage = async (req, res, next) => {
  try {
    const result = await saveMessage(
      req.user._id,
      req.body
    );

    res.status(result.created ? 201 : 200).json({
      success: true,
      message: result.message,
      created: result.created,
    });
  } catch (error) {
    next(error);
  }
};

// Retrieve conversation messages
export const getMessages = async (req, res, next) => {
  try {
    const idResult = objectIdSchema.safeParse(
      req.params.conversationId
    );

    if (!idResult.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    const queryResult =
      messageHistorySchema.safeParse(req.query);

    if (!queryResult.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination parameters",
      });
    }

    // Correct argument order
    const result = await getMessageHistory(
      idResult.data,
      req.user._id,
      queryResult.data
    );

    res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};