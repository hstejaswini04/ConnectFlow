import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { useAuth } from "../context/AuthContext";
import useSocket from "../hooks/useSocket";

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

  const activeIdRef = useRef(null);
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
      refreshConversations(true);
    }, 350);
  }, [refreshConversations]);

  // REFRESH CONNECTION PERMISSIONS

  const refreshPermissions = useCallback(async () => {
    const version = ++permissionVersion.current;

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
    if (activeIdRef.current === id) return;

    historyVersion.current += 1;
    activeIdRef.current = id;

    clearTimeout(readTimer.current);

    setMessages([]);
    setHasMore(false);
    setNextCursor(null);
    setLoadingOlder(false);
    setLoadingMessages(Boolean(id));
    setActiveId(id);
  }, []);

  // RELOAD CURRENT HISTORY

  const reloadHistory = useCallback(() => {
    historyVersion.current += 1;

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

    const loadHistory = async () => {
      setLoadingMessages(true);

      try {
        const result = await getMessages(activeId);

        if (
          !active ||
          activeIdRef.current !== activeId ||
          version !== historyVersion.current
        ) {
          return;
        }

        // Replace history instead of restoring
        // previously deleted messages.

        setMessages(result.messages);

        setHasMore(result.hasMore);
        setNextCursor(result.nextCursor);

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
      } catch {
        if (
          active &&
          version === historyVersion.current
        ) {
          setError("Unable to load message history.");
        }
      } finally {
        if (
          active &&
          version === historyVersion.current
        ) {
          setLoadingMessages(false);
        }
      }
    };

    loadHistory();

    return () => {
      active = false;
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

    const handleNewMessage = (message) => {
      const conversationId =
        getId(message.conversationId);

      const senderId = getId(message.senderId);

      const isActive =
        activeIdRef.current === conversationId;

      if (isActive) {
        setMessages((previous) =>
          mergeMessages(previous, [message])
        );

        // Prevent an older history response
        // from overwriting the new message.
        reloadHistory();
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
      const conversationId =
        getId(message.conversationId);

      if (activeIdRef.current === conversationId) {
        setMessages((previous) =>
          previous.map((item) => {
            if (item._id === message._id) {
              return message;
            }

            if (getId(item.replyTo) === message._id) {
              return {
                ...item,
                replyTo: message.deletedAt
                  ? null
                  : {
                      ...item.replyTo,
                      content: message.content,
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

    // INDIVIDUAL DELIVERY AND READ RECEIPTS

    const handleReceipt = (data) => {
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

    const handleDisconnect = () => {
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

  const emitAction = async (event, payload) => {
    if (!socket?.connected) {
      throw new Error(
        "Waiting for server connection."
      );
    }

    const result = await socket
      .timeout(15000)
      .emitWithAck(event, payload);

    if (!result?.success) {
      throw new Error(
        result?.message || "Unable to complete action."
      );
    }

    return result;
  };

  // SEND MESSAGE WITH OPTIONAL REPLY

  const sendMessage = async (
    content,
    clientMessageId,
    replyTo = null
  ) => {
    const conversationId = activeIdRef.current;

    if (
      !conversationId ||
      !canMessage(conversationId)
    ) {
      throw new Error(
        "Messaging is unavailable for this conversation."
      );
    }

    if (!content.trim()) return;

    await emitAction("message:send", {
      conversationId,
      clientMessageId,
      content: content.trim(),
      replyTo,
    });

    if (activeIdRef.current === conversationId) {
      reloadHistory();
    }

    scheduleRefresh();
  };

  // EDIT MESSAGE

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
    if (!activeId || !nextCursor || loadingOlder) {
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

  // LOGOUT

  const handleLogout = async () => {
    try {
      await logout();
      socket?.disconnect();
    } catch {
      setError(
        "Unable to sign out. Please try again."
      );
    }
  };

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

  // UI

  return (
    <main
      className={
        `chat-layout ${activeId ? "chat-open" : ""}`
      }
    >
      <ChatSidebar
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

      <DashboardSettings />

      {error && (
        <div className="chat-toast" role="alert">
          <span>{error}</span>

          <button
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}
    </main>
  );
}