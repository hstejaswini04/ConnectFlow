import { setChatPin } from "../services/chat.service";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { useAuth } from "../context/AuthContext";
import useSocket from "../hooks/useSocket";
import useReactionUpdates from "../hooks/useReactionUpdates";

import ChatSidebar from "../components/ChatSidebar";
import ChatWindow from "../components/ChatWindow";
import NewChatModal from "../components/NewChatModal";
import DashboardSettings from "../components/DashboardSettings.jsx";

import {
  getConversations,
  getMessages,
  getId,
  clearChat,
  deleteChat,
} from "../services/chat.service";

import {
  getConnections,
} from "../services/connection.service";

import {
  saveLastConversation,
  getLastConversation,
  clearLastConversation,
} from "../utils/chatSession";

import { createMessageCache } from "../utils/messageCache";

import NotificationBell from "../components/NotificationBell";
import NotificationToast from "../components/NotificationToast";

import useNotifications from "../hooks/useNotifications";
import useMessageNotifications from "../hooks/useMessageNotifications";

import "../styles/notification-dashboard.css";
import "../styles/chat.css";

// MESSAGE HELPERS

const mergeMessages = (previous, incoming) => {
  const map = new Map();

  [...previous, ...incoming].forEach((message) => {
    map.set(message._id, message);
  });

  return Array.from(map.values()).sort((a, b) => {
    const difference =
      new Date(a.createdAt) - new Date(b.createdAt);

    return difference || a._id.localeCompare(b._id);
  });
};

const addReceipt = (receipts = [], userId, at) => {
  if (
    receipts.some(
      (receipt) => getId(receipt.userId) === userId
    )
  ) {
    return receipts;
  }

  return [...receipts, { userId, at }];
};

const getErrorMessage = (error, fallback) =>
  error.response?.data?.message ||
  error.message ||
  fallback;

export default function ChatPage() {
  const { user, logout } = useAuth();

  const { socket, connected } = useSocket(user.id);

  // STATE

  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [modal, setModal] = useState(null);

  const [onlineUsers, setOnlineUsers] = useState([]);
  const [typingUsers, setTypingUsers] = useState({});

  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);

  const [error, setError] = useState("");
  const [historyRevision, setHistoryRevision] = useState(0);
  const [permissionsReady, setPermissionsReady] = useState(false);

  const messageCacheRef = useRef(null);
  const cacheGeneration = useRef(0);
  const historyAbortRef = useRef(null);

  if (!messageCacheRef.current) {
    messageCacheRef.current = createMessageCache();
  }

  // NOTIFICATIONS

  const notificationCenter = useNotifications({
    userId: user.id,
    enabled: user.preferences?.notifications !== false,
  });

  useMessageNotifications({
    socket,
    userId: user.id,
    activeId,
    addNotification: notificationCenter.addNotification,
  });

  const activeIdRef = useRef(null);

  // REACTIONS

  const invalidateReactionCache = useCallback(
    (conversationId) => {
      cacheGeneration.current += 1;

      messageCacheRef.current.invalidate(
        user.id,
        conversationId
      );
    },
    [user.id]
  );

  useReactionUpdates({
    socket,
    activeId,
    setMessages,
    onInvalidate: invalidateReactionCache,
  });

  const restoredChatRef = useRef(false);
  const conversationsRef = useRef([]);
  const readTimer = useRef(null);
  const refreshTimer = useRef(null);

  const refreshVersion = useRef(0);
  const historyVersion = useRef(0);
  const permissionVersion = useRef(0);

  const allowedContacts = useRef(new Set());
  const permissionsReadyRef = useRef(false);

  const activeConversation = conversations.find(
    (conversation) => conversation._id === activeId
  );

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    return () => {
      cacheGeneration.current += 1;
      messageCacheRef.current.clear();
      historyAbortRef.current?.abort();
    };
  }, [user.id]);

  // CHECK MESSAGING PERMISSION

  const canMessage = useCallback((conversationId) => {
    const conversation = conversationsRef.current.find(
      (item) => item._id === conversationId
    );

    if (!conversation) return false;

    if (conversation.canSendMessages === false) {
      return false;
    }

    if (conversation.type === "group") {
      return true;
    }

    if (!permissionsReadyRef.current) {
      return false;
    }

    const otherMember = conversation.members.find(
      (member) => getId(member.userId) !== user.id
    );

    return Boolean(
      otherMember &&
      allowedContacts.current.has(
        getId(otherMember.userId)
      )
    );
  }, [user.id]);

  // REFRESH CONVERSATIONS

  const refreshConversations = useCallback(async (
    silent = false
  ) => {
    const version = ++refreshVersion.current;

    if (!silent) setLoadingChats(true);

    try {
      const result = await getConversations();

      if (version === refreshVersion.current) {
        const visible = result.filter(
          (conversation) => !conversation.hidden
        );

        conversationsRef.current = visible;
        setConversations(visible);
      }
    } catch {
      if (!silent) {
        setError("Unable to load conversations.");
      }
    } finally {
      if (version === refreshVersion.current) {
        setLoadingChats(false);
      }
    }
  }, []);

  const scheduleRefresh = useCallback(() => {
    clearTimeout(refreshTimer.current);

    refreshTimer.current = setTimeout(() => {
      refreshTimer.current = null;
      refreshConversations(true);
    }, 1000);
  }, [refreshConversations]);

  // REFRESH CONNECTION PERMISSIONS

  const refreshPermissions = useCallback(async () => {
    const version = ++permissionVersion.current;

    cacheGeneration.current += 1;
    messageCacheRef.current.clear();

    permissionsReadyRef.current = false;
    setPermissionsReady(false);

    allowedContacts.current = new Set();

    setOnlineUsers([]);
    setTypingUsers({});

    setConversations((previous) =>
      previous.map((conversation) => ({
        ...conversation,

        members: conversation.members.map((member) => {
          if (
            !member.userId ||
            typeof member.userId !== "object" ||
            getId(member.userId) === user.id
          ) {
            return member;
          }

          const profile = { ...member.userId };

          delete profile.lastSeen;
          delete profile.bio;

          return {
            ...member,
            userId: profile,
          };
        }),
      }))
    );

    try {
      const contacts = await getConnections();

      if (version !== permissionVersion.current) {
        return false;
      }

      allowedContacts.current = new Set(
        contacts
          .map((contact) =>
            getId(contact.user || contact)
          )
          .filter(Boolean)
      );

      permissionsReadyRef.current = true;
      setPermissionsReady(true);

      await refreshConversations(true);

      return version === permissionVersion.current;
    } catch {
      if (version === permissionVersion.current) {
        setError(
          "Unable to verify connection permissions."
        );
      }

      return false;
    }
  }, [refreshConversations, user.id]);

  // SELECT CONVERSATION

  const selectConversation = useCallback((id) => {
    restoredChatRef.current = true;

    if (id) {
      saveLastConversation(user.id, id);
    } else {
      clearLastConversation(user.id);
    }

    if (activeIdRef.current === id) return;

    historyVersion.current += 1;
    activeIdRef.current = id;

    clearTimeout(readTimer.current);

    historyAbortRef.current?.abort();

    const cached =
      id &&
      socket?.connected &&
      permissionsReadyRef.current &&
      canMessage(id) &&
      document.visibilityState === "visible"
        ? messageCacheRef.current.get(user.id, id)
        : null;

    setMessages(cached?.messages || []);
    setHasMore(cached?.hasMore || false);
    setNextCursor(cached?.nextCursor || null);
    setLoadingOlder(false);
    setLoadingMessages(Boolean(id && !cached));
    setActiveId(id);
  }, [user.id, socket, canMessage]);

  // RESTORE LAST AUTHORIZED CONVERSATION

  useEffect(() => {
    if (
      restoredChatRef.current ||
      loadingChats ||
      !permissionsReady
    ) {
      return;
    }

    restoredChatRef.current = true;

    const savedId = getLastConversation(user.id);

    if (!savedId) return;

    const savedChat = conversations.find(
      (conversation) =>
        conversation._id === savedId &&
        !conversation.hidden
    );

    if (savedChat && canMessage(savedId)) {
      selectConversation(savedId);
    } else {
      clearLastConversation(user.id);
    }
  }, [
    user.id,
    loadingChats,
    permissionsReady,
    conversations,
    canMessage,
    selectConversation,
  ]);

  // RELOAD CURRENT HISTORY

  const reloadHistory = useCallback(() => {
    historyVersion.current += 1;
    cacheGeneration.current += 1;

    messageCacheRef.current.clear();

    historyAbortRef.current?.abort();

    setLoadingOlder(false);
    setHasMore(false);
    setNextCursor(null);

    setHistoryRevision((previous) => previous + 1);
  }, []);

  // MARK AS READ

  const markAsRead = useCallback((conversationId) => {
    if (
      !socket?.connected ||
      !conversationId ||
      !canMessage(conversationId)
    ) {
      return;
    }

    if (
      document.visibilityState !== "visible" ||
      activeIdRef.current !== conversationId
    ) {
      return;
    }

    clearTimeout(readTimer.current);

    readTimer.current = setTimeout(() => {
      if (
        socket.connected &&
        activeIdRef.current === conversationId &&
        document.visibilityState === "visible" &&
        canMessage(conversationId)
      ) {
        socket.emit("conversation:read", {
          conversationId,
        });
      }
    }, 300);
  }, [socket, canMessage]);

  // INITIAL LOAD

  useEffect(() => {
    refreshConversations();
    refreshPermissions();

    return () => {
      clearTimeout(refreshTimer.current);
      clearTimeout(readTimer.current);
    };
  }, [refreshConversations, refreshPermissions]);

  // LOAD MESSAGE HISTORY

  useEffect(() => {
    if (!activeId) return;

    let active = true;

    const version = ++historyVersion.current;

    const controller = new AbortController();

    historyAbortRef.current?.abort();
    historyAbortRef.current = controller;

    const generation = cacheGeneration.current;

    const cached =
      socket?.connected &&
      permissionsReadyRef.current &&
      canMessage(activeId) &&
      document.visibilityState === "visible"
        ? messageCacheRef.current.get(user.id, activeId)
        : null;

    const loadHistory = async () => {
      setLoadingMessages(!cached);

      try {
        const result = await getMessages(
          activeId,
          undefined,
          { signal: controller.signal }
        );

        if (
          !active ||
          activeIdRef.current !== activeId ||
          version !== historyVersion.current
        ) {
          return;
        }

        // Replace history to respect message deletion.

        setMessages(result.messages);

        setHasMore(result.hasMore);
        setNextCursor(result.nextCursor);

        if (
          generation === cacheGeneration.current &&
          socket?.connected &&
          permissionsReadyRef.current &&
          canMessage(activeId) &&
          document.visibilityState === "visible"
        ) {
          messageCacheRef.current.set(
            user.id,
            activeId,
            result
          );
        }

        if (
          socket?.connected &&
          canMessage(activeId)
        ) {
          result.messages.forEach((message) => {
            if (
              !message.deletedAt &&
              getId(message.senderId) !== user.id &&
              !message.deliveredTo?.some(
                (receipt) =>
                  getId(receipt.userId) === user.id
              )
            ) {
              socket.emit("message:delivered", {
                messageId: message._id,
              });
            }
          });

          markAsRead(activeId);
        }
      } catch (err) {
        if (
          !controller.signal.aborted &&
          active &&
          version === historyVersion.current
        ) {
          cacheGeneration.current += 1;
          messageCacheRef.current.clear();

          setMessages([]);
          setHasMore(false);
          setNextCursor(null);

          setError(
            getErrorMessage(
              err,
              "Unable to load message history."
            )
          );
        }
      } finally {
        if (
          active &&
          version === historyVersion.current
        ) {
          setLoadingMessages(false);
        }

        if (historyAbortRef.current === controller) {
          historyAbortRef.current = null;
        }
      }
    };

    loadHistory();

    return () => {
      active = false;
      controller.abort();

      if (historyAbortRef.current === controller) {
        historyAbortRef.current = null;
      }
    };
  }, [
    activeId,
    connected,
    socket,
    user.id,
    markAsRead,
    canMessage,
    historyRevision,
  ]);

  // REAL-TIME EVENTS

  useEffect(() => {
    if (!socket) return;

    const refreshPresence = () => {
      const version = permissionVersion.current;

      socket.timeout(5000).emit(
        "presence:list",
        (err, result) => {
          if (
            !err &&
            result?.success &&
            version === permissionVersion.current &&
            permissionsReadyRef.current
          ) {
            setOnlineUsers(
              result.onlineUsers.filter((id) =>
                allowedContacts.current.has(id)
              )
            );
          }
        }
      );
    };

    const handleReady = async () => {
      const ready = await refreshPermissions();

      if (ready) refreshPresence();
    };

    const handleConnectionUpdate = async () => {
      const ready = await refreshPermissions();

      if (ready) refreshPresence();
    };

    // NEW TEXT OR MEDIA MESSAGE

    const handleNewMessage = (message) => {
      const conversationId =
        getId(message.conversationId);

      if (!conversationId) return;

      cacheGeneration.current += 1;

      messageCacheRef.current.invalidate(
        user.id,
        conversationId
      );

      const senderId = getId(message.senderId);

      const isActive =
        activeIdRef.current === conversationId;

      if (isActive) {
        setMessages((previous) =>
          mergeMessages(previous, [message])
        );

        if (historyAbortRef.current) {
          reloadHistory();
        }
      }

      if (
        senderId !== user.id &&
        !message.deletedAt
      ) {
        socket.emit("message:delivered", {
          messageId: message._id,
        });

        if (isActive) {
          markAsRead(conversationId);
        }
      }

      scheduleRefresh();
    };

    // EDITED OR UNSENT MESSAGE

    const handleMessageUpdated = (message) => {
      cacheGeneration.current += 1;
      messageCacheRef.current.clear();

      const conversationId =
        getId(message.conversationId);

      if (activeIdRef.current === conversationId) {
        setMessages((previous) =>
          previous.map((item) => {
            if (item._id === message._id) {
              return {
                ...message,

                reactions: message.deletedAt
                  ? []
                  : message.reactions ??
                    item.reactions ??
                    [],
              };
            }

            if (getId(item.replyTo) === message._id) {
              return {
                ...item,

                replyTo: message.deletedAt
                  ? null
                  : {
                      ...item.replyTo,
                      content: message.content,
                      type: message.type,
                    },
              };
            }

            return item;
          })
        );

        reloadHistory();
      }

      scheduleRefresh();
    };

    // DELETE MESSAGE FOR ME

    const handleMessageHidden = ({
      messageId,
      conversationId,
    }) => {
      cacheGeneration.current += 1;
      messageCacheRef.current.clear();

      if (activeIdRef.current === conversationId) {
        setMessages((previous) =>
          previous
            .filter((item) => item._id !== messageId)
            .map((item) =>
              getId(item.replyTo) === messageId
                ? { ...item, replyTo: null }
                : item
            )
        );

        reloadHistory();
      }

      refreshConversations(true);
    };

    // CLEAR CHAT

    const handleChatCleared = ({
      conversationId,
    }) => {
      cacheGeneration.current += 1;
      messageCacheRef.current.clear();

      if (activeIdRef.current === conversationId) {
        setMessages([]);
        reloadHistory();
      }

      refreshConversations(true);
    };

    // DELETE CHAT

    const handleChatDeleted = ({
      conversationId,
    }) => {
      cacheGeneration.current += 1;
      messageCacheRef.current.clear();

      if (activeIdRef.current === conversationId) {
        selectConversation(null);
      }

      refreshVersion.current += 1;

      setConversations((previous) =>
        previous.filter(
          (item) => item._id !== conversationId
        )
      );

      refreshConversations(true);
    };

    const handleChatReopened = () => {
      cacheGeneration.current += 1;
      messageCacheRef.current.clear();

      refreshConversations(true);
    };

    // UNREAD COUNT

    const handleUnread = ({
      conversationId,
      unreadCount,
    }) => {
      setConversations((previous) =>
        previous.map((item) =>
          item._id === conversationId
            ? { ...item, unreadCount }
            : item
        )
      );
    };

    // ONLINE PRESENCE

    const handlePresence = ({
      userId,
      isOnline,
      lastSeen,
    }) => {
      if (
        !permissionsReadyRef.current ||
        !allowedContacts.current.has(userId)
      ) {
        return;
      }

      setOnlineUsers((previous) =>
        isOnline
          ? [...new Set([...previous, userId])]
          : previous.filter((id) => id !== userId)
      );

      if (!isOnline && lastSeen) {
        setConversations((previous) =>
          previous.map((conversation) => ({
            ...conversation,

            members: conversation.members.map(
              (member) =>
                getId(member.userId) === userId
                  ? {
                      ...member,
                      userId: {
                        ...member.userId,
                        lastSeen,
                      },
                    }
                  : member
            ),
          }))
        );
      }
    };

    // TYPING INDICATOR

    const handleTyping = (data) => {
      if (!canMessage(data.conversationId)) {
        return;
      }

      setTypingUsers((previous) => {
        const current =
          previous[data.conversationId] || [];

        const remaining = current.filter(
          (person) => person.userId !== data.userId
        );

        return {
          ...previous,

          [data.conversationId]: data.isTyping
            ? [...remaining, data]
            : remaining,
        };
      });
    };

    // DELIVERY AND READ RECEIPTS

    const handleReceipt = (data) => {
      cacheGeneration.current += 1;
      messageCacheRef.current.clear();

      setMessages((previous) =>
        previous.map((message) => {
          if (
            message._id !== data.messageId ||
            message.deletedAt
          ) {
            return message;
          }

          return {
            ...message,

            deliveredTo: addReceipt(
              message.deliveredTo,
              data.userId,
              data.at
            ),

            readBy:
              data.status === "read"
                ? addReceipt(
                    message.readBy,
                    data.userId,
                    data.at
                  )
                : message.readBy,
          };
        })
      );
    };

    // SOCKET DISCONNECTION

    const handleDisconnect = () => {
      cacheGeneration.current += 1;
      messageCacheRef.current.clear();

      permissionVersion.current += 1;

      permissionsReadyRef.current = false;
      allowedContacts.current = new Set();

      setPermissionsReady(false);
      setOnlineUsers([]);
      setTypingUsers({});
    };

    const events = {
      "socket:ready": handleReady,
      "connection:update": handleConnectionUpdate,

      "message:new": handleNewMessage,
      "message:updated": handleMessageUpdated,
      "message:hidden": handleMessageHidden,
      "message:receipt": handleReceipt,

      "conversation:cleared": handleChatCleared,
      "conversation:pinned": () => {
        void refreshConversations(true);
      },
      "conversation:deleted": handleChatDeleted,
      "conversation:reopened": handleChatReopened,
      "conversation:unread": handleUnread,

      "presence:update": handlePresence,
      "typing:update": handleTyping,

      disconnect: handleDisconnect,
    };

    Object.entries(events).forEach(
      ([event, handler]) => {
        socket.on(event, handler);
      }
    );

    if (socket.connected) {
      handleReady();
    }

    return () => {
      Object.entries(events).forEach(
        ([event, handler]) => {
          socket.off(event, handler);
        }
      );
    };
  }, [
    socket,
    user.id,
    markAsRead,
    canMessage,
    refreshPermissions,
    refreshConversations,
    scheduleRefresh,
    reloadHistory,
    selectConversation,
  ]);

  // REFRESH WHEN TAB BECOMES VISIBLE

  useEffect(() => {
    const handleVisibility = async () => {
      if (document.visibilityState !== "visible") {
        cacheGeneration.current += 1;
        messageCacheRef.current.clear();
        return;
      }

      await refreshPermissions();

      if (activeIdRef.current) {
        reloadHistory();
        markAsRead(activeIdRef.current);
      }
    };

    document.addEventListener(
      "visibilitychange",
      handleVisibility
    );

    return () => {
      document.removeEventListener(
        "visibilitychange",
        handleVisibility
      );
    };
  }, [
    markAsRead,
    refreshPermissions,
    reloadHistory,
  ]);

  // SOCKET ACTION HELPER

  const emitAction = async (
    event,
    payload,
    timeout = 15000
  ) => {
    if (!socket?.connected) {
      throw new Error(
        "Waiting for server connection."
      );
    }

    const result = await socket
      .timeout(timeout)
      .emitWithAck(event, payload);

    if (!result?.success) {
      throw new Error(
        result?.message ||
        "Unable to complete action."
      );
    }

    return result;
  };

  // SEND TEXT OR MEDIA MESSAGE

  const sendMessage = async (
    content,
    clientMessageId,
    replyTo = null,
    attachmentIds = [],
    requestedConversationId = null
  ) => {
    const conversationId =
      requestedConversationId ||
      activeIdRef.current;

    if (
      !conversationId ||
      conversationId !== activeIdRef.current ||
      !canMessage(conversationId)
    ) {
      throw new Error(
        "Messaging is unavailable for this conversation."
      );
    }

    if (typeof content !== "string") {
      throw new Error("Invalid message content.");
    }

    const text = content.trim();

    if (text.length > 4000) {
      throw new Error(
        "Messages cannot exceed 4000 characters."
      );
    }

    // Validate attachment IDs before sending.

    if (
      !Array.isArray(attachmentIds) ||
      attachmentIds.length > 5
    ) {
      throw new Error(
        "A maximum of five attachments is allowed."
      );
    }

    const normalizedIds = attachmentIds.map(
      (id) => String(id).toLowerCase()
    );

    if (
      normalizedIds.some(
        (id) => !/^[a-f0-9]{24}$/.test(id)
      ) ||
      new Set(normalizedIds).size !==
        normalizedIds.length
    ) {
      throw new Error(
        "Invalid or duplicate attachment IDs."
      );
    }

    if (!text && normalizedIds.length === 0) {
      throw new Error(
        "Enter a message or select an attachment."
      );
    }

    // Uploads are already completed through REST.
    // Only attachment IDs are sent through Socket.IO.

    const result = await emitAction(
      "message:send",
      {
        conversationId,
        clientMessageId,
        content: text,
        replyTo,
        attachmentIds: normalizedIds,
      },
      normalizedIds.length > 0
        ? 30000
        : 15000
    );

    cacheGeneration.current += 1;

    messageCacheRef.current.invalidate(
      user.id,
      conversationId
    );

    if (activeIdRef.current === conversationId) {
      const confirmedMessage = result.message;

      if (
        confirmedMessage?._id &&
        getId(confirmedMessage.conversationId) === conversationId &&
        !historyAbortRef.current
      ) {
        setMessages((previous) =>
          previous.some(
            (item) => item._id === confirmedMessage._id
          )
            ? previous
            : mergeMessages(previous, [confirmedMessage])
        );
      } else {
        reloadHistory();
      }
    }

    scheduleRefresh();

    return result.message;
  };

  // EDIT MESSAGE OR CAPTION

  const handleEditMessage = async (
    messageId,
    content
  ) => {
    const conversationId = activeIdRef.current;

    if (!canMessage(conversationId)) {
      throw new Error(
        "Messaging is unavailable for this conversation."
      );
    }

    await emitAction("message:edit", {
      messageId,
      content: content.trim(),
    });

    if (activeIdRef.current === conversationId) {
      reloadHistory();
    }

    scheduleRefresh();
  };

  // DELETE MESSAGE FOR ME

  const handleDeleteMessage = async (messageId) => {
    const conversationId = activeIdRef.current;

    await emitAction("message:delete-for-me", {
      messageId,
    });

    if (activeIdRef.current === conversationId) {
      setMessages((previous) =>
        previous.filter(
          (message) => message._id !== messageId
        )
      );

      reloadHistory();
    }

    scheduleRefresh();
  };

  // UNSEND MESSAGE FOR EVERYONE

  const handleUnsendMessage = async (messageId) => {
    const conversationId = activeIdRef.current;

    await emitAction("message:unsend", {
      messageId,
    });

    if (activeIdRef.current === conversationId) {
      reloadHistory();
    }

    scheduleRefresh();
  };

  // CLEAR CONVERSATION

  const handleClearChat = async () => {
    const conversationId = activeIdRef.current;

    if (!conversationId) return;

    try {
      await clearChat(conversationId);

      if (activeIdRef.current === conversationId) {
        setMessages([]);
        reloadHistory();
      }

      await refreshConversations(true);
    } catch (error) {
      throw new Error(
        getErrorMessage(
          error,
          "Unable to clear chat."
        )
      );
    }
  };

  // DELETE CONVERSATION

  const handlePinChat = async (conversationId, pinned) => {
    try {
      const updated = await setChatPin(
        conversationId,
        pinned
      );

      refreshVersion.current += 1;

      const next = conversationsRef.current.map(
        (item) =>
          item._id === conversationId
            ? {
                ...item,
                pinnedAt: updated.pinnedAt || null,
              }
            : item
      );

      conversationsRef.current = next;
      setConversations(next);

      await refreshConversations(true);
    } catch (error) {
      throw new Error(
        getErrorMessage(error, "Unable to update chat pin.")
      );
    }
  };

  const handleDeleteChat = async () => {
    const conversationId = activeIdRef.current;

    if (!conversationId) return;

    try {
      await deleteChat(conversationId);

      if (activeIdRef.current === conversationId) {
        selectConversation(null);
      }

      refreshVersion.current += 1;

      setConversations((previous) =>
        previous.filter(
          (item) => item._id !== conversationId
        )
      );

      await refreshConversations(true);
    } catch (error) {
      throw new Error(
        getErrorMessage(
          error,
          "Unable to delete chat."
        )
      );
    }
  };

  // TYPING

  const sendTyping = useCallback((
    conversationId,
    isTyping
  ) => {
    if (
      socket?.connected &&
      conversationId &&
      (!isTyping || canMessage(conversationId))
    ) {
      socket.emit("typing:set", {
        conversationId,
        isTyping,
      });
    }
  }, [socket, canMessage]);

  // LOAD OLDER MESSAGES

  const loadOlderMessages = async () => {
    if (
      !activeId ||
      !nextCursor ||
      loadingOlder
    ) {
      return;
    }

    const requestedChat = activeId;
    const version = historyVersion.current;

    setLoadingOlder(true);

    try {
      const result = await getMessages(
        requestedChat,
        nextCursor
      );

      if (
        activeIdRef.current !== requestedChat ||
        version !== historyVersion.current
      ) {
        return;
      }

      setMessages((previous) =>
        mergeMessages(result.messages, previous)
      );

      setHasMore(result.hasMore);
      setNextCursor(result.nextCursor);
    } catch {
      if (
        activeIdRef.current === requestedChat &&
        version === historyVersion.current
      ) {
        setError("Unable to load older messages.");
      }
    } finally {
      if (
        activeIdRef.current === requestedChat &&
        version === historyVersion.current
      ) {
        setLoadingOlder(false);
      }
    }
  };

  // NEW CONVERSATION

  const handleCreated = (conversation) => {
    refreshVersion.current += 1;

    const updated = [
      conversation,

      ...conversationsRef.current.filter(
        (item) => item._id !== conversation._id
      ),
    ];

    conversationsRef.current = updated;
    setConversations(updated);

    selectConversation(conversation._id);
    setModal(null);

    refreshPermissions();
  };

  // OPEN NOTIFICATION

  const handleOpenNotification = async (item) => {
    if (!item) return;

    if (item.conversationId) {
      try {
        const latest = await getConversations();

        const available = latest.filter(
          (conversation) => !conversation.hidden
        );

        const target = available.find(
          (conversation) =>
            conversation._id === item.conversationId
        );

        if (!target) {
          setError(
            "This conversation is no longer available."
          );
          return;
        }

        refreshVersion.current += 1;

        conversationsRef.current = available;
        setConversations(available);

        selectConversation(target._id);
      } catch {
        setError("Unable to open this conversation.");
        return;
      }
    } else if (
      item.type === "request" ||
      item.type === "accepted"
    ) {
      setModal("private");
    }

    notificationCenter.markAsRead(item.id);
    notificationCenter.dismissToast(item.id);
  };

  // LOGOUT

  const handleLogout = async () => {
    notificationCenter.clearNotifications();

    cacheGeneration.current += 1;
    messageCacheRef.current.clear();

    historyAbortRef.current?.abort();

    try {
      await logout();

      clearLastConversation(user.id);

      socket?.disconnect();
    } catch {
      setError(
        "Unable to sign out. Please try again."
      );
    }
  };

  // MESSAGING PERMISSION

  const messagingAllowed = Boolean(
    activeConversation &&
    activeConversation.canSendMessages !== false &&
    (
      activeConversation.type === "group" ||
      (
        permissionsReady &&
        canMessage(activeId)
      )
    )
  );

  // USER INTERFACE

  return (
    <main
      className={
        `chat-layout ${activeId ? "chat-open" : ""}`
      }
    >
      <ChatSidebar
        notificationBell={
          <NotificationBell
            notifications={
              notificationCenter.notifications
            }
            unreadCount={
              notificationCenter.unreadCount
            }
            onMarkAsRead={
              notificationCenter.markAsRead
            }
            onMarkAllAsRead={
              notificationCenter.markAllAsRead
            }
            onRemove={
              notificationCenter.removeNotification
            }
            onClear={
              notificationCenter.clearNotifications
            }
            onOpen={handleOpenNotification}
          />
        }
        user={user}
        conversations={conversations}
        activeId={activeId}
        onSelect={selectConversation}
        onNewChat={() => setModal("private")}
        onNewGroup={() => setModal("group")}
        onLogout={handleLogout}
        onRefresh={() => refreshConversations()}
        loading={loadingChats}
        onlineUsers={onlineUsers}
      />

      <ChatWindow
        key={activeId || "welcome"}
        user={user}
        conversation={activeConversation}
        messages={messages}
        loading={loadingMessages}
        loadingOlder={loadingOlder}
        hasMore={hasMore}
        onLoadMore={loadOlderMessages}
        onBack={() => selectConversation(null)}
        onNewChat={() => setModal("private")}
        onlineUsers={onlineUsers}
        typingUsers={typingUsers[activeId] || []}
        connected={connected && messagingAllowed}
        socketConnected={connected}
        canSendMessages={messagingAllowed}
        onSend={sendMessage}
        onTyping={sendTyping}
        onEditMessage={handleEditMessage}
        onDeleteMessage={handleDeleteMessage}
        onUnsendMessage={handleUnsendMessage}
        onClearChat={handleClearChat}
        onDeleteChat={handleDeleteChat}
        onPinChat={handlePinChat}
        socket={socket}
      />

      {modal && (
        <NewChatModal
          key={modal}
          mode={modal}
          onClose={() => setModal(null)}
          onCreated={handleCreated}
          onChanged={refreshPermissions}
          socket={socket}
        />
      )}

      <NotificationToast
        notifications={notificationCenter.toasts}
        onDismiss={notificationCenter.dismissToast}
        onOpen={handleOpenNotification}
      />

      <DashboardSettings />

      {error && (
        <div className="chat-toast" role="alert">
          <span>{error}</span>

          <button
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            Ã—
          </button>
        </div>
      )}
    </main>
  );
}