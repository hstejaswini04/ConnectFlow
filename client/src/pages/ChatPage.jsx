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

import {
  getConversations,
  getMessages,
  getId,
} from "../services/chat.service";

import DashboardSettings from "../components/DashboardSettings.jsx";

import "../styles/chat.css";

const mergeMessages = (previous, incoming) => {
  const map = new Map();

  [...previous, ...incoming].forEach((message) => {
    map.set(message._id, message);
  });

  return Array.from(map.values()).sort((a, b) => {
    const difference =
      new Date(a.createdAt) - new Date(b.createdAt);

    return difference ||
      a._id.localeCompare(b._id);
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

export default function ChatPage() {
  const { user, logout } = useAuth();

  const { socket, connected } = useSocket(user.id);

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

  const activeIdRef = useRef(null);
  const conversationsRef = useRef([]);
  const readTimer = useRef(null);
  const refreshTimer = useRef(null);
  const refreshVersion = useRef(0);

  const activeConversation = conversations.find(
    (conversation) => conversation._id === activeId
  );

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  const refreshConversations = useCallback(async (
    silent = false
  ) => {
    const version = ++refreshVersion.current;

    if (!silent) setLoadingChats(true);

    try {
      const result = await getConversations();

      if (version === refreshVersion.current) {
        setConversations(result);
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

  const selectConversation = useCallback((id) => {
    if (activeIdRef.current === id) return;

    activeIdRef.current = id;

    setMessages([]);
    setHasMore(false);
    setNextCursor(null);
    setLoadingOlder(false);
    setLoadingMessages(Boolean(id));
    setActiveId(id);
  }, []);

  const markAsRead = useCallback((conversationId) => {
    if (!socket?.connected || !conversationId) return;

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
        document.visibilityState === "visible"
      ) {
        socket.emit("conversation:read", {
          conversationId,
        });
      }
    }, 300);
  }, [socket]);

  useEffect(() => {
    refreshConversations();

    return () => {
      clearTimeout(refreshTimer.current);
      clearTimeout(readTimer.current);
    };
  }, [refreshConversations]);

  // Load message history when a conversation opens
  // or the socket reconnects.
  useEffect(() => {
    if (!activeId) return;

    let active = true;

    const loadHistory = async () => {
      setLoadingMessages(true);

      try {
        const result = await getMessages(activeId);

        if (
          !active ||
          activeIdRef.current !== activeId
        ) {
          return;
        }

        setMessages((previous) =>
          mergeMessages(result.messages, previous)
        );

        setHasMore(result.hasMore);
        setNextCursor(result.nextCursor);

        if (socket?.connected) {
          result.messages.forEach((message) => {
            if (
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
        if (active) {
          setError("Unable to load message history.");
        }
      } finally {
        if (active) setLoadingMessages(false);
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
  ]);

  // Register real-time event listeners.
  useEffect(() => {
    if (!socket) return;

    const handleReady = () => {
      refreshConversations(true);

      socket.timeout(5000).emit(
        "presence:list",
        (err, result) => {
          if (!err && result?.success) {
            setOnlineUsers(result.onlineUsers);
          }
        }
      );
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
      }

      if (senderId !== user.id) {
        socket.emit("message:delivered", {
          messageId: message._id,
        });

        if (isActive) {
          markAsRead(conversationId);
        }
      }

      setConversations((previous) => {
        const existing = previous.find(
          (item) => item._id === conversationId
        );

        if (!existing) return previous;

        if (
          existing.lastMessage?.createdAt &&
          new Date(existing.lastMessage.createdAt) >
            new Date(message.createdAt)
        ) {
          return previous;
        }

        const updated = {
          ...existing,
          lastMessage: message,
          lastMessageAt: message.createdAt,
        };

        return [
          updated,
          ...previous.filter(
            (item) => item._id !== conversationId
          ),
        ];
      });

      scheduleRefresh();
    };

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

    const handlePresence = ({
      userId,
      isOnline,
      lastSeen,
    }) => {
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

    const handleTyping = (data) => {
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

    const handleReceipt = (data) => {
      setMessages((previous) =>
        previous.map((message) => {
          if (message._id !== data.messageId) {
            return message;
          }

          return {
            ...message,

            deliveredTo: addReceipt(
              message.deliveredTo,
              data.userId,
              data.at
            ),
          };
        })
      );
    };

    const handleRead = ({
      conversationId,
      userId: readerId,
      readAt,
    }) => {
      setMessages((previous) =>
        previous.map((message) => {
          if (
            getId(message.conversationId) !== conversationId ||
            getId(message.senderId) === readerId ||
            new Date(message.createdAt) > new Date(readAt)
          ) {
            return message;
          }

          return {
            ...message,

            deliveredTo: addReceipt(
              message.deliveredTo,
              readerId,
              readAt
            ),

            readBy: addReceipt(
              message.readBy,
              readerId,
              readAt
            ),
          };
        })
      );
    };

    const handleDisconnect = () => {
      setOnlineUsers([]);
      setTypingUsers({});
    };

    socket.on("socket:ready", handleReady);
    socket.on("message:new", handleNewMessage);
    socket.on("conversation:unread", handleUnread);
    socket.on("presence:update", handlePresence);
    socket.on("typing:update", handleTyping);
    socket.on("message:receipt", handleReceipt);
    socket.on("conversation:read", handleRead);
    socket.on("disconnect", handleDisconnect);

    if (socket.connected) {
      handleReady();
    }

    return () => {
      socket.off("socket:ready", handleReady);
      socket.off("message:new", handleNewMessage);
      socket.off("conversation:unread", handleUnread);
      socket.off("presence:update", handlePresence);
      socket.off("typing:update", handleTyping);
      socket.off("message:receipt", handleReceipt);
      socket.off("conversation:read", handleRead);
      socket.off("disconnect", handleDisconnect);
    };
  }, [
    socket,
    user.id,
    markAsRead,
    refreshConversations,
    scheduleRefresh,
  ]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        refreshConversations(true);

        if (activeIdRef.current) {
          markAsRead(activeIdRef.current);
        }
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
  }, [markAsRead, refreshConversations]);

  const sendMessage = async (
    content,
    clientMessageId
  ) => {
    const conversationId = activeIdRef.current;

    if (!socket?.connected || !connected) {
      throw new Error("Waiting for server connection.");
    }

    if (!conversationId || !content.trim()) {
      return;
    }

    const result = await socket
      .timeout(10000)
      .emitWithAck("message:send", {
        conversationId,
        clientMessageId,
        content: content.trim(),
      });

    if (!result.success) {
      throw new Error(
        result.message || "Unable to send message."
      );
    }

    if (activeIdRef.current === conversationId) {
      setMessages((previous) =>
        mergeMessages(previous, [result.message])
      );
    }

    scheduleRefresh();
  };

  const sendTyping = useCallback((
    conversationId,
    isTyping
  ) => {
    if (socket?.connected) {
      socket.emit("typing:set", {
        conversationId,
        isTyping,
      });
    }
  }, [socket]);

  const loadOlderMessages = async () => {
    if (!activeId || !nextCursor || loadingOlder) {
      return;
    }

    const requestedChat = activeId;

    setLoadingOlder(true);

    try {
      const result = await getMessages(
        requestedChat,
        nextCursor
      );

      if (activeIdRef.current !== requestedChat) {
        return;
      }

      setMessages((previous) =>
        mergeMessages(result.messages, previous)
      );

      setHasMore(result.hasMore);
      setNextCursor(result.nextCursor);
    } catch {
      if (activeIdRef.current === requestedChat) {
        setError("Unable to load older messages.");
      }
    } finally {
      if (activeIdRef.current === requestedChat) {
        setLoadingOlder(false);
      }
    }
  };

  const handleCreated = (conversation) => {
    setConversations((previous) => [
      conversation,

      ...previous.filter(
        (item) => item._id !== conversation._id
      ),
    ]);

    selectConversation(conversation._id);
    setModal(null);
  };

  const handleLogout = async () => {
    try {
      await logout();
      socket?.disconnect();
    } catch {
      setError("Unable to sign out. Please try again.");
    }
  };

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
        connected={connected}
        onSend={sendMessage}
        onTyping={sendTyping}
      />

      {modal && (
        <NewChatModal
          key={modal}
          mode={modal}
          onClose={() => setModal(null)}
          onCreated={handleCreated}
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
            Ã—
          </button>
        </div>
      )}
    </main>
  );
}
