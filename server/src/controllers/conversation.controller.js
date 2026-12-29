import Conversation from "../models/Conversation.js";

import {
  findMemberConversation,
  generatePrivateKey,
  formatConversation,
  reopenConversation,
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

    const formatted = created
      ? await formatConversation(
          conversation,
          currentUserId
        )
      : await reopenConversation(
          conversation._id,
          currentUserId
        );

    return res.status(created ? 201 : 200).json({
      success: true,

      message: created
        ? "Private conversation created."
        : "Private conversation opened.",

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
    }).sort({
      lastMessageAt: -1,
      _id: -1,
    });

    const formatted = [];

    // Process in batches to avoid excessive
    // simultaneous database requests.

    const batchSize = 10;

    for (
      let index = 0;
      index < conversations.length;
      index += batchSize
    ) {
      const batch = conversations.slice(
        index,
        index + batchSize
      );

      const results = await Promise.all(
        batch.map((conversation) =>
          formatConversation(
            conversation,
            currentUserId
          )
        )
      );

      formatted.push(
        ...results.filter(
          (conversation) => !conversation.hidden
        )
      );
    }

    formatted.sort((first, second) => {
      const difference =
        new Date(second.lastMessageAt).getTime() -
        new Date(first.lastMessageAt).getTime();

      return (
        difference ||
        String(second._id).localeCompare(
          String(first._id)
        )
      );
    });

    return res.json({
      success: true,
      conversations: formatted.slice(0, 100),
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