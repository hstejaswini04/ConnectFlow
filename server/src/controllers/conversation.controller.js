import Conversation from "../models/Conversation.js";

import {
  findMemberConversation,
  generatePrivateKey,
  formatConversation,
} from "../services/conversation.service.js";

import {
  requirePrivateChatPermission,
  requireGroupCreationPermission,
} from "../services/chatPermission.service.js";

import {
  objectIdSchema,
} from "../validators/chat.validator.js";

// CREATE PRIVATE CONVERSATION

export const createPrivateConversation = async (
  req,
  res,
  next
) => {
  try {
    const currentUserId = String(req.user._id);
    const targetId = req.body.userId;

    await requirePrivateChatPermission(
      currentUserId,
      targetId
    );

    const privateKey = generatePrivateKey(
      currentUserId,
      targetId
    );

    let conversation = await Conversation.findOne({
      type: "private",
      privateKey,
    });

    let created = false;

    if (!conversation) {
      try {
        conversation = await Conversation.create({
          type: "private",

          privateKey,

          createdBy: currentUserId,

          members: [
            {
              userId: currentUserId,
              role: "member",
            },
            {
              userId: targetId,
              role: "member",
            },
          ],
        });

        created = true;
      } catch (error) {
        if (error.code !== 11000) {
          throw error;
        }

        conversation = await Conversation.findOne({
          type: "private",
          privateKey,
        });

        if (!conversation) {
          throw error;
        }
      }
    }

    const formatted = await formatConversation(
      conversation,
      currentUserId
    );

    return res.status(created ? 201 : 200).json({
      success: true,

      message: created
        ? "Private conversation created."
        : "Private conversation already exists.",

      conversation: formatted,
    });
  } catch (error) {
    next(error);
  }
};

// CREATE GROUP CONVERSATION

export const createGroupConversation = async (
  req,
  res,
  next
) => {
  try {
    const currentUserId = String(req.user._id);

    const { name, memberIds } = req.body;

    await requireGroupCreationPermission(
      currentUserId,
      memberIds
    );

    const conversation = await Conversation.create({
      type: "group",

      name,

      createdBy: currentUserId,

      members: [
        {
          userId: currentUserId,
          role: "admin",
        },

        ...memberIds.map((userId) => ({
          userId,
          role: "member",
        })),
      ],
    });

    const formatted = await formatConversation(
      conversation,
      currentUserId
    );

    return res.status(201).json({
      success: true,
      message: "Group conversation created.",
      conversation: formatted,
    });
  } catch (error) {
    next(error);
  }
};

// GET ALL AUTHORIZED CONVERSATIONS

export const getConversations = async (
  req,
  res,
  next
) => {
  try {
    const currentUserId = String(req.user._id);

    const conversations = await Conversation.find({
      "members.userId": currentUserId,
    })
      .sort({
        lastMessageAt: -1,
        _id: -1,
      })
      .limit(100);

    const formatted = await Promise.all(
      conversations.map((conversation) =>
        formatConversation(
          conversation,
          currentUserId
        )
      )
    );

    return res.json({
      success: true,
      conversations: formatted,
    });
  } catch (error) {
    next(error);
  }
};

// GET SINGLE AUTHORIZED CONVERSATION

export const getConversation = async (
  req,
  res,
  next
) => {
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

    const currentUserId = String(req.user._id);

    const conversation =
      await findMemberConversation(
        result.data,
        currentUserId
      );

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found.",
      });
    }

    const formatted = await formatConversation(
      conversation,
      currentUserId
    );

    return res.json({
      success: true,
      conversation: formatted,
    });
  } catch (error) {
    next(error);
  }
};