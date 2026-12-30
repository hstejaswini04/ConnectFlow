import { getIO } from "../sockets/index.js";
import { setConversationPin } from "../services/conversation.service.js";
import Conversation from "../models/Conversation.js";

import {
  findMemberConversation,
  generatePrivateKey,
  formatConversation,
  formatConversations,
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
// OPTIMIZED REQUEST-SCOPED FORMATTING

export const getConversations = async (
  req,
  res,
  next
) => {
  try {
    const currentUserId = String(req.user._id);

    // Retrieve only conversations belonging
    // to the authenticated user.

    const conversations = await Conversation.find({
      "members.userId": currentUserId,
    }).sort({
      lastMessageAt: -1,
      _id: -1,
    });

    // Avoid unnecessary database queries
    // when the user has no conversations.

    if (!conversations.length) {
      return res.json({
        success: true,
        conversations: [],
      });
    }

    // Reuse connection permissions and
    // batch-load member profiles.

    const formatted = await formatConversations(
      conversations,
      currentUserId
    );

    // Sort using the latest message visible
    // to the authenticated user.

    formatted.sort((first, second) => {

      const firstPin = first.pinnedAt
        ? new Date(first.pinnedAt).getTime()
        : 0;

      const secondPin = second.pinnedAt
        ? new Date(second.pinnedAt).getTime()
        : 0;

      if (firstPin !== secondPin) {
        return secondPin - firstPin;
      }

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

// UPDATE PERSONAL CONVERSATION PIN

export const updateConversationPin = async (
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

    const conversation = await setConversationPin(
      result.data,
      req.user._id,
      req.body.pinned
    );

    // Synchronize personal pins across the user's devices.
    try {
      getIO()
        .to(`user:${String(req.user._id)}`)
        .emit("conversation:pinned", {
          conversationId: result.data,
        });
    } catch (error) {
      console.error(
        "Pin synchronization failed:",
        error.name
      );
    }


    return res.json({
      success: true,
      conversation,
    });
  } catch (error) {
    next(error);
  }
};