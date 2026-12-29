import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  MessagesSquare,
  ArrowLeft,
  Send,
  Check,
  CheckCheck,
  Smile,
  ShieldCheck,
  LoaderCircle,
  WifiOff,
} from "lucide-react";

import EmojiPicker, { Theme } from "emoji-picker-react";

import Avatar from "./Avatar";

import {
  getChatName,
  getOtherMember,
  getId,
  formatTime,
} from "../services/chat.service";

export default function ChatWindow({
  user,
  conversation,
  messages,
  loading,
  loadingOlder,
  onlineUsers = [],
  typingUsers = [],
  hasMore,
  connected,
  onLoadMore,
  onBack,
  onNewChat,
  onSend,
  onTyping,
}) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [sendError, setSendError] = useState("");

  const bottomRef = useRef(null);
  const messageAreaRef = useRef(null);
  const inputRef = useRef(null);

  const typingTimer = useRef(null);
  const lastTypingAt = useRef(0);
  const pendingMessage = useRef(null);
  const previousLastId = useRef(null);
  const scrollRestore = useRef(null);

  const conversationId = conversation?._id;

  const lastMessageId =
    messages[messages.length - 1]?._id;

  useEffect(() => {
    if (
      !loading &&
      lastMessageId !== previousLastId.current
    ) {
      previousLastId.current = lastMessageId;

      bottomRef.current?.scrollIntoView({
        behavior: "instant",
      });
    }
  }, [lastMessageId, loading]);

  useEffect(() => {
    if (!loadingOlder && scrollRestore.current) {
      const area = messageAreaRef.current;
      const previous = scrollRestore.current;

      if (area) {
        area.scrollTop =
          previous.top +
          area.scrollHeight -
          previous.height;
      }

      scrollRestore.current = null;
    }
  }, [loadingOlder]);

  useEffect(() => {
    return () => {
      clearTimeout(typingTimer.current);

      if (conversationId) {
        onTyping(conversationId, false);
      }
    };
  }, [conversationId, onTyping]);

  const stopTyping = () => {
    clearTimeout(typingTimer.current);
    lastTypingAt.current = 0;

    if (conversationId) {
      onTyping(conversationId, false);
    }
  };

  const updateDraft = (value) => {
    const text = value.slice(0, 4000);

    setDraft(text);
    setSendError("");

    if (
      pendingMessage.current &&
      pendingMessage.current.content !== text.trim()
    ) {
      pendingMessage.current = null;
    }

    if (!text.trim()) {
      stopTyping();
      return;
    }

    const now = Date.now();

    if (now - lastTypingAt.current > 1000) {
      onTyping(conversationId, true);
      lastTypingAt.current = now;
    }

    clearTimeout(typingTimer.current);

    typingTimer.current = setTimeout(
      stopTyping,
      2000
    );
  };

  const handleSend = async (event) => {
    event?.preventDefault();

    if (!draft.trim() || sending || !connected) {
      return;
    }

    const content = draft.trim();

    if (
      !pendingMessage.current ||
      pendingMessage.current.content !== content
    ) {
      pendingMessage.current = {
        id: crypto.randomUUID(),
        content,
      };
    }

    setSending(true);
    setSendError("");
    setShowEmoji(false);

    stopTyping();

    try {
      await onSend(
        content,
        pendingMessage.current.id
      );

      setDraft("");
      pendingMessage.current = null;

      inputRef.current?.focus();
    } catch (error) {
      setSendError(
        error.message ||
        "Message not sent. Please retry."
      );
    } finally {
      setSending(false);
    }
  };

  const handleLoadOlder = () => {
    const area = messageAreaRef.current;

    if (area) {
      scrollRestore.current = {
        top: area.scrollTop,
        height: area.scrollHeight,
      };
    }

    onLoadMore();
  };

  if (!conversation) {
    return (
      <section className="chat-window welcome-window">
        <div className="welcome-content">
          <div className="welcome-icon">
            <MessagesSquare size={65} />
          </div>

          <span className="eyebrow">
            YOUR SPACE TO CONNECT
          </span>

          <h1>
            Welcome to Connect
            <span className="accent">Flow</span>
          </h1>

          <p>
            Select a conversation or start a new one.
            Meaningful connections begin with a message.
          </p>

          <button
            className="auth-submit"
            onClick={onNewChat}
          >
            <MessagesSquare size={19} />
            Start a conversation
          </button>

          <div className="welcome-security">
            <ShieldCheck size={15} />
            Protected conversation access
          </div>
        </div>
      </section>
    );
  }

  const name = getChatName(conversation, user.id);
  const other = getOtherMember(conversation, user.id);

  const isGroup = conversation.type === "group";
  const isOnline = onlineUsers.includes(getId(other));

  const recipientIds = conversation.members
    .map((member) => getId(member.userId))
    .filter((id) => id !== user.id);

  const typingText =
    typingUsers.length === 1
      ? `${typingUsers[0].name || "Someone"} is typing...`
      : `${typingUsers.length} people are typing...`;

  return (
    <section className="chat-window">
      <header className="chat-header">
        <button
          className="icon-button mobile-back"
          aria-label="Back to conversations"
          onClick={onBack}
        >
          <ArrowLeft size={22} />
        </button>

        <Avatar
          name={name}
          size={46}
          group={isGroup}
          online={!isGroup && isOnline}
        />

        <div className="header-info">
          <h3>{name}</h3>

          <span
            className={
              typingUsers.length ||
              (!isGroup && isOnline)
                ? "online-text"
                : ""
            }
          >
            {typingUsers.length > 0
              ? typingText
              : isGroup
                ? `${conversation.members.length} members`
                : isOnline
                  ? "Online"
                  : other?.lastSeen
                    ? `Last seen ${new Date(
                        other.lastSeen
                      ).toLocaleString()}`
                    : "Offline"}
          </span>
        </div>

        <div
          className="connection-status"
          style={{
            color: connected ? "#38bfa9" : "#fbbf24",
            fontSize: "11px",
            display: "flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          {connected
            ? <span className="status-dot" />
            : <WifiOff size={15} />}

          {connected ? "Connected" : "Reconnecting"}
        </div>
      </header>

      <div
        className="message-area"
        ref={messageAreaRef}
      >
        {hasMore && (
          <button
            className="load-more"
            onClick={handleLoadOlder}
            disabled={loadingOlder}
          >
            {loadingOlder
              ? "Loading..."
              : "Load older messages"}
          </button>
        )}

        {loading && messages.length === 0 ? (
          <p className="list-status">
            Loading messages...
          </p>
        ) : messages.length === 0 ? (
          <div className="empty-messages">
            <MessagesSquare size={40} />
            <h3>Start the conversation</h3>
            <p>Send your first message.</p>
          </div>
        ) : (
          messages.map((message, index) => {
            const own =
              getId(message.senderId) === user.id;

            const previous = messages[index - 1];

            const showDate =
              !previous ||
              new Date(previous.createdAt).toDateString() !==
              new Date(message.createdAt).toDateString();

            const read =
              recipientIds.length > 0 &&
              recipientIds.every((id) =>
                message.readBy?.some(
                  (receipt) =>
                    getId(receipt.userId) === id
                )
              );

            const delivered =
              read ||
              (
                recipientIds.length > 0 &&
                recipientIds.every((id) =>
                  message.deliveredTo?.some(
                    (receipt) =>
                      getId(receipt.userId) === id
                  )
                )
              );

            return (
              <div key={message._id}>
                {showDate && (
                  <div className="message-date">
                    <span>
                      {new Date(
                        message.createdAt
                      ).toLocaleDateString(undefined, {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                )}

                <div
                  className={
                    `message-row ${
                      own ? "own" : "received"
                    }`
                  }
                >
                  {!own && (
                    <Avatar
                      name={
                        message.senderId?.name || "User"
                      }
                      size={30}
                    />
                  )}

                  <div className="message-bubble">
                    {!own && isGroup && (
                      <span className="message-sender">
                        {message.senderId?.name}
                      </span>
                    )}

                    <p>
                      {message.deletedAt
                        ? "This message was deleted"
                        : message.content}
                    </p>

                    <div className="message-meta">
                      <span>
                        {formatTime(message.createdAt)}
                      </span>

                      {own && (
                        delivered ? (
                          <span
                            title={
                              read ? "Read" : "Delivered"
                            }
                          >
                            <CheckCheck
                              size={15}
                              color={
                                read
                                  ? "#5eead4"
                                  : "#b7c5d5"
                              }
                            />
                          </span>
                        ) : (
                          <span title="Sent">
                            <Check size={15} />
                          </span>
                        )
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}

        <div ref={bottomRef} />
      </div>

      {typingUsers.length > 0 && (
        <div
          style={{
            padding: "8px 30px",
            color: "#38bfa9",
            fontSize: "12px",
            fontStyle: "italic",
          }}
        >
          {typingText}
        </div>
      )}

      {sendError && (
        <div
          role="alert"
          style={{
            padding: "8px 25px",
            color: "#fca5a5",
            fontSize: "12px",
          }}
        >
          {sendError}
        </div>
      )}

      <form
        className="chat-composer"
        onSubmit={handleSend}
        style={{ position: "relative" }}
      >
        {showEmoji && (
          <div
            style={{
              position: "absolute",
              bottom: "85px",
              left: "15px",
              zIndex: 20,
            }}
          >
            <EmojiPicker
              theme={Theme.DARK}
              width={280}
              height={350}
              lazyLoadEmojis
              onEmojiClick={(emoji) => {
                updateDraft(draft + emoji.emoji);
                setShowEmoji(false);
                inputRef.current?.focus();
              }}
            />
          </div>
        )}

        <button
          type="button"
          className="icon-button"
          aria-label="Emoji picker"
          disabled={!connected || sending}
          onClick={() =>
            setShowEmoji((previous) => !previous)
          }
        >
          <Smile size={24} />
        </button>

        <textarea
          ref={inputRef}
          rows={1}
          maxLength={4000}
          value={draft}
          aria-label="Message"
          placeholder={
            connected
              ? "Type a message..."
              : "Waiting for connection..."
          }
          disabled={!connected || sending}
          onChange={(event) =>
            updateDraft(event.target.value)
          }
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              handleSend();
            }
          }}
        />

        <button
          type="submit"
          className="send-button"
          aria-label="Send message"
          disabled={
            !connected ||
            !draft.trim() ||
            sending
          }
        >
          {sending
            ? <LoaderCircle
                size={21}
                className="spinner"
              />
            : <Send size={21} />}
        </button>
      </form>
    </section>
  );
}