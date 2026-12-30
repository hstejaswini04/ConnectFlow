import "../styles/emoji-picker-fixes.css";
import "../styles/chat-overlay-fixes.css";
import PinnedMessageBanner from "./PinnedMessageBanner";
import useMessagePins from "../hooks/useMessagePins";
import { Pin as MessagePinIcon, PinOff as MessageUnpinIcon } from "lucide-react";

import VoiceRecorder from "./VoiceRecorder.jsx";
import useVoiceRecorder from "../hooks/useVoiceRecorder.js";

import { Pin as ChatPinIcon, PinOff as ChatUnpinIcon } from "lucide-react";
import "../styles/chat-media-layout.css";
import "../styles/chat-actions.css";

import { useEffect, useRef, useState, lazy, Suspense } from "react";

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
  MoreVertical,
  ChevronDown,
  Reply,
  Copy,
  Pencil,
  Trash2,
  Eraser,
  X,
} from "lucide-react";

const EmojiPicker = lazy(() => import("emoji-picker-react"));

import Avatar from "./Avatar";
import MessageReactionControls from "./MessageReactionControls";
import SwipeableMessage from "./SwipeableMessage";
import AttachmentPicker from "./AttachmentPicker";
import MessageAttachments from "./MessageAttachments";
import useAttachments from "../hooks/useAttachments";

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
  socketConnected = connected,
  canSendMessages = true,
  onLoadMore,
  onBack,
  onNewChat,
  onSend,
  onTyping,
  onEditMessage,
  onDeleteMessage,
  onUnsendMessage,
  onClearChat,
  onDeleteChat,
  onPinChat,
  socket,
}) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [sendError, setSendError] = useState("");

  const [messageMenu, setMessageMenu] = useState(null);
  const [chatMenu, setChatMenu] = useState(false);

  const [replyTo, setReplyTo] = useState(null);
  const [editingMessage, setEditingMessage] = useState(null);

  const [actionBusy, setActionBusy] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [notice, setNotice] = useState("");

  const bottomRef = useRef(null);
  const messageAreaRef = useRef(null);
  const inputRef = useRef(null);

  const typingTimer = useRef(null);
  const lastTypingAt = useRef(0);
  const pendingMessage = useRef(null);
  const previousLastId = useRef(null);
  const scrollRestore = useRef(null);
  const noticeTimer = useRef(null);
  const sendLock = useRef(false);

  const conversationId = conversation?._id;

  const media = useAttachments(conversationId);
  const voice = useVoiceRecorder();

  const messagePins = useMessagePins(
    conversationId,
    socket
  );

  const [pinJump, setPinJump] = useState(null);
  const pinJumpRequest = useRef(null);

  const jumpToPinnedMessage = (messageId) => {
    pinJumpRequest.current = null;

    setPinJump({
      id: String(messageId),
      attempts: 0,
    });
  };

  useEffect(() => {
    if (!pinJump || loading || loadingOlder) return;

    const element = document.getElementById(
      `cf-message-${pinJump.id}`
    );

    if (element) {
      element.scrollIntoView({
        behavior: window.matchMedia(
          "(prefers-reduced-motion: reduce)"
        ).matches ? "instant" : "smooth",
        block: "center",
      });

      element.animate(
        [
          { backgroundColor: "rgba(167,151,203,.30)" },
          { backgroundColor: "transparent" },
        ],
        { duration: 1800 }
      );

      setPinJump(null);
      return;
    }

    if (!hasMore || pinJump.attempts >= 20) {
      setPinJump(null);

      window.alert(
        "Unable to locate the pinned message. Load more history and try again."
      );

      return;
    }

    if (pinJumpRequest.current) return;

    const request = {};
    pinJumpRequest.current = request;

    Promise.resolve()
      .then(() => onLoadMore())
      .then(() => {
        if (pinJumpRequest.current !== request) return;

        pinJumpRequest.current = null;

        setPinJump((current) =>
          current === pinJump
            ? {
                ...current,
                attempts: current.attempts + 1,
              }
            : current
        );
      })
      .catch(() => {
        if (pinJumpRequest.current !== request) return;

        pinJumpRequest.current = null;
        setPinJump(null);
      });
  }, [
    pinJump,
    messages,
    loading,
    loadingOlder,
    hasMore,
    onLoadMore,
  ]);

  useEffect(() => {
    return () => {
      pinJumpRequest.current = null;
    };
  }, [conversationId]);



  // Voice recording safety
  useEffect(() => {
    if (
      (editingMessage || !connected) &&
      voice.status !== "idle"
    ) {
      voice.cancelRecording();
    }
  }, [editingMessage, connected, voice.status]);


  const canSubmit =
    voice.status === "idle" &&
    connected &&
    !sending &&
    !actionBusy &&
    (
      editingMessage
        ? Boolean(draft.trim())
        : (
            (!media.hasAttachments ||
              media.allAttachmentsReady) &&
            Boolean(
              draft.trim() ||
              media.allAttachmentsReady
            )
          )
    );

  const lastMessageId =
    messages[messages.length - 1]?._id;

  // SCROLL TO LATEST MESSAGE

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

  // PRESERVE SCROLL WHEN LOADING OLDER MESSAGES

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

  // CLEANUP

  useEffect(() => {
    return () => {
      clearTimeout(typingTimer.current);

      if (conversationId) {
        onTyping(conversationId, false);
      }
    };
  }, [conversationId, onTyping]);

  useEffect(() => {
    return () => {
      clearTimeout(noticeTimer.current);
    };
  }, []);

  // CLOSE MENUS

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        !event.target.closest?.(".cf-menu-wrapper")
      ) {
        setMessageMenu(null);
        setChatMenu(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setMessageMenu(null);
        setChatMenu(false);
        setShowEmoji(false);
      }
    };

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, []);

  // CANCEL INVALID REPLY OR EDIT TARGETS

  useEffect(() => {
    if (loading || sending) return;

    if (replyTo) {
      const current = messages.find(
        (item) => item._id === replyTo._id
      );

      if (!current || current.deletedAt) {
        setReplyTo(null);
        pendingMessage.current = null;
      }
    }

    if (editingMessage) {
      const current = messages.find(
        (item) => item._id === editingMessage._id
      );

      if (!current || current.deletedAt) {
        setEditingMessage(null);
        setDraft("");
      }
    }
  }, [
    messages,
    replyTo,
    editingMessage,
    loading,
    sending,
  ]);

  // TYPING

  const stopTyping = () => {
    clearTimeout(typingTimer.current);
    lastTypingAt.current = 0;

    if (conversationId) {
      onTyping(conversationId, false);
    }
  };

  const updateDraft = (value) => {
    if (sendLock.current) return;

    const text = value.slice(0, 4000);

    setDraft(text);
    setSendError("");

    if (
      pendingMessage.current &&
      pendingMessage.current.content !== text.trim()
    ) {
      pendingMessage.current = null;
    }

    if (!text.trim() || editingMessage) {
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

  // SUCCESS NOTICE

  const showNotice = (message) => {
    clearTimeout(noticeTimer.current);

    setNotice(message);

    noticeTimer.current = setTimeout(() => {
      setNotice("");
    }, 2500);
  };

  // REPLY

  const startReply = (message) => {
    if (
      !connected ||
      message.deletedAt ||
      sendLock.current ||
      actionBusy
    ) {
      return;
    }

    if (editingMessage) {
      setDraft("");
    }

    setEditingMessage(null);
    setReplyTo(message);
    setMessageMenu(null);
    setSendError("");

    pendingMessage.current = null;

    inputRef.current?.focus();
  };

  // EDIT MESSAGE

  const startEdit = (message) => {
    if (
      !connected ||
      message.deletedAt ||
      sendLock.current ||
      actionBusy
    ) {
      return;
    }

    if (media.hasAttachments) {
      setMessageMenu(null);

      setSendError(
        "Remove your selected attachments before editing a message."
      );

      return;
    }

    if (!message.content?.trim()) {
      setMessageMenu(null);

      setSendError(
        "This attachment does not have a caption to edit."
      );

      return;
    }

    setReplyTo(null);
    setEditingMessage(message);
    setDraft(message.content);
    setMessageMenu(null);
    setSendError("");

    pendingMessage.current = null;

    stopTyping();

    inputRef.current?.focus();
  };

  const cancelComposerAction = () => {
    if (sendLock.current) return;

    if (editingMessage) {
      setDraft("");
    }

    setEditingMessage(null);
    setReplyTo(null);
    setSendError("");

    pendingMessage.current = null;

    inputRef.current?.focus();
  };

  // COPY MESSAGE

  const copyMessage = async (message) => {
    setMessageMenu(null);

    if (!message.content) return;

    try {
      await navigator.clipboard.writeText(
        message.content
      );

      showNotice("Message copied.");
    } catch {
      setSendError("Unable to copy message.");
    }
  };

  // ATTACHMENT ACTIONS

  const handleAttachVoice = (recording) => {
    if (
      !recording?.file ||
      !connected ||
      sending ||
      actionBusy ||
      editingMessage ||
      media.remainingSlots < 1
    ) {
      return;
    }

    handleAddAttachments([
      {
        file: recording.file,
        category: "voice",
      },
    ]);

    voice.cancelRecording();
  };

const handleAddAttachments = (files) => {
    if (
      sendLock.current ||
      !connected ||
      actionBusy ||
      editingMessage
    ) {
      return;
    }

    pendingMessage.current = null;
    setSendError("");

    media.addAttachments(files);
  };

  const handleRemoveAttachment = (localId) => {
    if (sendLock.current || actionBusy) return;

    pendingMessage.current = null;

    media.removeAttachment(localId);
  };

  const handleRetryAttachment = (localId) => {
    if (
      sendLock.current ||
      actionBusy ||
      !connected
    ) {
      return;
    }

    pendingMessage.current = null;

    media.retryAttachment(localId);
  };

  // SEND MESSAGE OR SAVE EDIT

  const handleSend = async (event) => {
    if (voice.status !== "idle") {
      event?.preventDefault();
      return;
    }

    event?.preventDefault();

    if (
      sendLock.current ||
      sending ||
      actionBusy ||
      !connected ||
      !conversationId
    ) {
      return;
    }

    const content = draft.trim();

    if (editingMessage && !content) {
      return;
    }

    if (!editingMessage) {
      if (media.isUploading) {
        setSendError(
          "Please wait for your attachments to finish uploading."
        );

        return;
      }

      if (media.hasFailedUploads) {
        setSendError(
          "Retry or remove failed attachments before sending."
        );

        return;
      }

      if (
        media.hasAttachments &&
        !media.allAttachmentsReady
      ) {
        return;
      }

      if (!content && !media.allAttachmentsReady) {
        return;
      }
    }

    sendLock.current = true;

    setSending(true);
    setSendError("");
    setShowEmoji(false);

    stopTyping();

    try {
      if (editingMessage) {
        await onEditMessage(
          editingMessage._id,
          content
        );

        showNotice("Message edited.");
      } else {
        const replyId = replyTo?._id || null;

        const attachmentIds = [
          ...media.readyAttachmentIds,
        ];

        const attachmentKey =
          JSON.stringify(attachmentIds);

        if (
          !pendingMessage.current ||
          pendingMessage.current.content !== content ||
          pendingMessage.current.replyTo !== replyId ||
          pendingMessage.current.attachmentKey !==
            attachmentKey
        ) {
          pendingMessage.current = {
            id: crypto.randomUUID(),
            content,
            replyTo: replyId,
            attachmentKey,
          };
        }

        await onSend(
          content,
          pendingMessage.current.id,
          replyId,
          attachmentIds,
          conversationId
        );

        media.markAttachmentsSent();
      }

      setDraft("");
      setReplyTo(null);
      setEditingMessage(null);

      pendingMessage.current = null;

      inputRef.current?.focus();
    } catch (error) {
      setSendError(
        error.message ||
          "Unable to complete action. Please retry."
      );
    } finally {
      sendLock.current = false;
      setSending(false);
    }
  };

  // CONFIRM DESTRUCTIVE ACTIONS

  const requestConfirmation = (
    type,
    message = null
  ) => {
    if (sendLock.current || actionBusy) return;

    setMessageMenu(null);
    setChatMenu(false);

    const actions = {
      deleteMessage: {
        title: "Delete message?",
        description:
          "This message will be removed only from your account. Other participants can still see it.",
        label: "Delete for me",
      },

      unsend: {
        title: "Unsend message?",
        description:
          "The message content will be removed for everyone. Participants may already have seen or downloaded it.",
        label: "Unsend",
      },

      clearChat: {
        title: "Clear chat?",
        description:
          "Your message history will be cleared. The conversation will remain in your chat list.",
        label: "Clear chat",
      },

      deleteChat: {
        title: "Delete chat?",
        description:
          "This conversation and its existing history will be removed from your account. Other participants will not be affected. New messages may make the chat reappear.",
        label: "Delete chat",
      },
    };

    setConfirmation({
      type,
      message,
      ...actions[type],
    });
  };

  const confirmAction = async () => {
    if (
      !confirmation ||
      actionBusy ||
      sendLock.current
    ) {
      return;
    }

    const { type, message } = confirmation;

    setActionBusy(true);
    setSendError("");

    try {
      switch (type) {
        case "deleteMessage":
          await onDeleteMessage(message._id);

          showNotice("Message deleted for you.");
          break;

        case "unsend":
          await onUnsendMessage(message._id);

          showNotice("Message unsent.");
          break;

        case "clearChat":
          await onClearChat();

          media.clearAttachments();

          setDraft("");
          setReplyTo(null);
          setEditingMessage(null);

          pendingMessage.current = null;

          showNotice("Chat cleared.");
          break;

        case "deleteChat":
          await onDeleteChat();
          break;

        default:
          throw new Error("Invalid action.");
      }

      setConfirmation(null);
    } catch (error) {
      setConfirmation(null);

      setSendError(
        error.message || "Unable to complete action."
      );
    } finally {
      setActionBusy(false);
    }
  };

  // LOAD OLDER MESSAGES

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

  // WELCOME SCREEN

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

  const name = getChatName(
    conversation,
    user.id
  );

  const other = getOtherMember(
    conversation,
    user.id
  );

  const isGroup = conversation.type === "group";

  const isOnline = onlineUsers.includes(
    getId(other)
  );

  const recipientIds = conversation.members
    .map((member) => getId(member.userId))
    .filter((id) => id !== user.id);

  const typingText =
    typingUsers.length === 1
      ? `${typingUsers[0].name || "Someone"} is typing...`
      : `${typingUsers.length} people are typing...`;

  return (
    <section className="chat-window">

      {/* CHAT HEADER */}

      <header className="chat-header">
        <button
          className="icon-button mobile-back"
          aria-label="Back to conversations"
          disabled={sending || actionBusy}
          onClick={onBack}
        >
          <ArrowLeft size={22} />
        </button>

        <Avatar
          user={isGroup ? undefined : other}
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

        <div className="cf-connection-status">
          {socketConnected
            ? <span className="status-dot" />
            : <WifiOff size={15} />}

          <span>
            {socketConnected
              ? "Connected"
              : "Reconnecting"}
          </span>
        </div>

        {/* CHAT OPTIONS */}

        <div className="cf-menu-wrapper">
          <button
            type="button"
            className="icon-button"
            title="Chat options"
            aria-label="Chat options"
            aria-expanded={chatMenu}
            disabled={actionBusy || sending}
            onClick={() => {
              setChatMenu((previous) => !previous);
              setMessageMenu(null);
            }}
          >
            <MoreVertical size={22} />
          </button>

          {chatMenu && (
            <div className="cf-dropdown cf-chat-dropdown">
              <button
                type="button"
                aria-label="Toggle chat pin"
                disabled={sending || actionBusy}
                onClick={async () => {
                  if (sending || actionBusy) return;

                  setChatMenu(false);
                  setActionBusy(true);

                  try {
                    await onPinChat(
                      conversation._id,
                      !conversation.pinnedAt
                    );
                  } catch (error) {
                    window.alert(
                      error.message || "Unable to update chat pin."
                    );
                  } finally {
                    setActionBusy(false);
                  }
                }}
              >
                {conversation.pinnedAt
                  ? <ChatUnpinIcon size={17} />
                  : <ChatPinIcon size={17} />}

                {conversation.pinnedAt
                  ? "Unpin chat"
                  : "Pin chat"}
              </button>

              <button
                type="button"
                aria-label="Close chat"
                disabled={sending || actionBusy}
                onClick={() => {
                  if (
                    (draft.trim() || media.hasAttachments) &&
                    !window.confirm("Discard unsent message and attachments?")
                  ) {
                    return;
                  }

                  setChatMenu(false);
                  onBack();
                }}
              >
                <X size={17} />
                Close chat
              </button>

              <button
                type="button"
                onClick={() =>
                  requestConfirmation("clearChat")
                }
              >
                <Eraser size={17} />
                Clear chat
              </button>

              <button
                type="button"
                className="cf-danger"
                onClick={() =>
                  requestConfirmation("deleteChat")
                }
              >
                <Trash2 size={17} />
                Delete chat
              </button>
            </div>
          )}
        </div>
      </header>

      {pinJump && (
        <div
          role="status"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 14px",
            fontSize: 12,
            flexShrink: 0,
          }}
        >
          <span>Locating pinned message...</span>

          <button
            type="button"
            onClick={() => {
              pinJumpRequest.current = null;
              setPinJump(null);
            }}
          >
            Cancel
          </button>
        </div>
      )}

      <PinnedMessageBanner
        pins={messagePins.pins}
        busy={messagePins.busy}
        error={messagePins.error}
        canModify={canSendMessages && connected}
        onJump={jumpToPinnedMessage}
        onUnpin={(id) => messagePins.togglePin(id, false)}
        onDismissError={messagePins.clearError}
      />


      {/* MESSAGE HISTORY */}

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
              new Date(
                previous.createdAt
              ).toDateString() !==
              new Date(
                message.createdAt
              ).toDateString();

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

            const deleted = Boolean(
              message.deletedAt
            );

            const quotedMessage =
              message.replyTo &&
              typeof message.replyTo === "object"
                ? message.replyTo
                : null;

            return (
              <div key={message._id}>
                {showDate && (
                  <div className="message-date">
                    <span>
                      {new Date(
                        message.createdAt
                      ).toLocaleDateString(
                        undefined,
                        {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        }
                      )}
                    </span>
                  </div>
                )}

                <SwipeableMessage
                  disabled={
                    !connected ||
                    deleted ||
                    sending ||
                    actionBusy
                  }
                  onReply={() =>
                    startReply(message)
                  }
                >
                  <div
                    id={`cf-message-${message._id}`}
                    className={`message-row ${
                      own ? "own" : "received"
                    }`}
                  >
                    {!own && (
                      <Avatar
                        user={message.senderId}
                        name={
                          message.senderId?.name ||
                          "User"
                        }
                        size={30}
                      />
                    )}

                    <div
                      className={`message-bubble ${
                        deleted
                          ? "cf-deleted-message"
                          : ""
                      }`}
                    >

                      {!deleted &&
                        messagePins.isPinned(message._id) && (
                          <span
                            title="Pinned message"
                            style={{
                              display: "flex",
                              justifyContent: "flex-end",
                              opacity: 0.7,
                              marginBottom: 3,
                            }}
                          >
                            <MessagePinIcon size={13} />
                          </span>
                        )}

{!own && isGroup && (
                        <span className="message-sender">
                          {message.senderId?.name}
                        </span>
                      )}

                      {/* MESSAGE ACTION MENU */}

                      <div className="cf-menu-wrapper cf-message-options">
                        <button
                          type="button"
                          className="cf-message-menu-button"
                          aria-label="Message options"
                          title="Message options"
                          aria-expanded={
                            messageMenu === message._id
                          }
                          disabled={
                            sending || actionBusy
                          }
                          onClick={() => {
                            setChatMenu(false);

                            setMessageMenu(
                              (previous) =>
                                previous === message._id
                                  ? null
                                  : message._id
                            );
                          }}
                        >
                          <ChevronDown size={16} />
                        </button>

                        {messageMenu === message._id && (
                          <div className="cf-dropdown cf-message-dropdown">

                            {!deleted && (
                              <>
                                <button
                                  type="button"
                                  disabled={!connected}
                                  onClick={() =>
                                    startReply(message)
                                  }
                                >
                                  <Reply size={16} />
                                  Reply
                                </button>

                                {message.content && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      copyMessage(message)
                                    }
                                  >
                                    <Copy size={16} />
                                    Copy
                                  </button>
                                )}
                              </>
                            )}

                            {own &&
                              !deleted &&
                              message.content?.trim() && (
                                <button
                                  type="button"
                                  disabled={
                                    !connected ||
                                    media.hasAttachments
                                  }
                                  onClick={() =>
                                    startEdit(message)
                                  }
                                >
                                  <Pencil size={16} />
                                  Edit
                                </button>
                              )}

                            {!deleted && canSendMessages && (
  <button
    type="button"
    disabled={
      !connected ||
      messagePins.busy ||
      messagePins.loading ||
      actionBusy ||
      sending
    }
    onClick={() => {
      setMessageMenu(null);

      void messagePins.togglePin(
        message._id,
        !messagePins.isPinned(message._id)
      );
    }}
  >
    {messagePins.isPinned(message._id)
      ? <MessageUnpinIcon size={16} />
      : <MessagePinIcon size={16} />}

    {messagePins.isPinned(message._id)
      ? "Unpin message"
      : "Pin message"}
  </button>
)}

<button
                              type="button"
                              className="cf-danger"
                              disabled={!socketConnected}
                              onClick={() =>
                                requestConfirmation(
                                  "deleteMessage",
                                  message
                                )
                              }
                            >
                              <Trash2 size={16} />
                              Delete for me
                            </button>

                            {own && !deleted && (
                              <button
                                type="button"
                                className="cf-danger"
                                disabled={!socketConnected}
                                onClick={() =>
                                  requestConfirmation(
                                    "unsend",
                                    message
                                  )
                                }
                              >
                                <X size={16} />
                                Unsend for everyone
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* QUOTED MESSAGE */}

                      {!deleted && quotedMessage && (
                        <div className="cf-reply-quote">
                          <strong>
                            {getId(
                              quotedMessage.senderId
                            ) === user.id
                              ? "You"
                              : quotedMessage.senderId?.name ||
                                "Message"}
                          </strong>

                          <span>
                            {quotedMessage.deletedAt
                              ? "Message unavailable"
                              : quotedMessage.content ||
                                (
                                  quotedMessage.type ===
                                  "media"
                                    ? "Attachment"
                                    : "Message unavailable"
                                )}
                          </span>
                        </div>
                      )}

                      {/* MEDIA ATTACHMENTS */}

                      {!deleted && (
                        <MessageAttachments
                          message={message}
                        />
                      )}

                      {/* MESSAGE TEXT OR CAPTION */}

                      {(deleted || message.content) && (
                        <p>
                          {deleted
                            ? "This message was unsent"
                            : message.content}
                        </p>
                      )}

                      {/* MESSAGE REACTIONS */}

                      {!deleted && (
                        <MessageReactionControls
                          message={message}
                          userId={user.id}
                          members={conversation.members}
                          disabled={
                            !connected ||
                            sending ||
                            actionBusy
                          }
                        />
                      )}

                      {/* MESSAGE METADATA */}

                      <div className="message-meta">
                        {message.editedAt && !deleted && (
                          <span className="cf-edited-label">
                            Edited
                          </span>
                        )}

                        <span>
                          {formatTime(message.createdAt)}
                        </span>

                        {own && !deleted && (
                          delivered ? (
                            <span
                              title={
                                read
                                  ? "Read"
                                  : "Delivered"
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
                </SwipeableMessage>
              </div>
            );
          })
        )}

        <div ref={bottomRef} />
      </div>

      {/* TYPING INDICATOR */}

      {typingUsers.length > 0 && (
        <div className="cf-typing-indicator">
          {typingText}
        </div>
      )}

      {/* SUCCESS NOTICE */}

      {notice && (
        <div
          className="cf-action-notice"
          role="status"
        >
          <Check size={16} />
          {notice}
        </div>
      )}

      {/* ERROR NOTICE */}

      {sendError && (
        <div
          className="cf-action-error"
          role="alert"
        >
          <span>{sendError}</span>

          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setSendError("")}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* CONNECTION RESTRICTION */}

      {!canSendMessages && socketConnected && (
        <div className="cf-restricted-notice">
          <ShieldCheck size={16} />

          Messaging is currently unavailable for this
          conversation.
        </div>
      )}

      {/* REPLY OR EDIT PREVIEW */}

      {(replyTo || editingMessage) && (
        <div className="cf-composer-preview">
          <div className="cf-preview-icon">
            {editingMessage
              ? <Pencil size={19} />
              : <Reply size={19} />}
          </div>

          <div className="cf-preview-content">
            <strong>
              {editingMessage
                ? "Editing message"
                : `Replying to ${
                    getId(replyTo?.senderId) === user.id
                      ? "yourself"
                      : replyTo?.senderId?.name ||
                        "message"
                  }`}
            </strong>

            <p>
              {editingMessage?.content ||
                replyTo?.content ||
                (
                  replyTo?.type === "media"
                    ? "Attachment"
                    : ""
                )}
            </p>
          </div>

          <button
            type="button"
            className="icon-button"
            aria-label="Cancel reply or edit"
            disabled={sending}
            onClick={cancelComposerAction}
          >
            <X size={20} />
          </button>
        </div>
      )}

      {/* ATTACHMENT PICKER */}



      {media.error && (
        <div
          className="cf-action-error"
          role="alert"
        >
          {media.error}
        </div>
      )}

      {/* MESSAGE COMPOSER */}

      <form
        className="chat-composer"
        onSubmit={handleSend}
        style={{ position: "relative" }}
      >
        {showEmoji && (
          <div className="cf-emoji-popup">
            <Suspense fallback={<div role="status" style={{ padding: 20 }}>Loading emojis...</div>}><EmojiPicker
              theme={
                document.documentElement.dataset.theme ===
                "light"
                  ? "light"
                  : "dark"
              }
              width={280}
              height={350}
              lazyLoadEmojis
              onEmojiClick={(emoji) => {
                updateDraft(
                  draft + emoji.emoji
                );

                setShowEmoji(false);

                inputRef.current?.focus();
              }}
            /></Suspense>
          </div>
        )}

        <button
          type="button"
          className="icon-button"
          aria-label="Emoji picker"
          disabled={
            !connected ||
            sending ||
            actionBusy
          }
          onClick={() =>
            setShowEmoji(
              (previous) => !previous
            )
          }
        >
          <Smile size={24} />
        </button>

        {!editingMessage && (
        <AttachmentPicker
          attachments={media.attachments}
          disabled={
            !connected ||
            sending ||
            actionBusy
          }
          onAdd={handleAddAttachments}
          onRemove={handleRemoveAttachment}
          onRetry={handleRetryAttachment}
        />
      )}

          {!editingMessage && (
            <VoiceRecorder
              recorder={voice}
              disabled={
                !connected ||
                sending ||
                actionBusy ||
                media.remainingSlots < 1 ||
                media.hasAttachments
              }
              onAttach={handleAttachVoice}
            />
          )}


        <textarea
          ref={inputRef}
          rows={1}
          maxLength={4000}
          value={draft}
          aria-label="Message"
          placeholder={
            !socketConnected
              ? "Waiting for connection..."
              : !canSendMessages
                ? "Messaging unavailable"
                : editingMessage
                  ? "Edit your message..."
                  : media.hasAttachments
                    ? "Add a caption..."
                    : "Type a message..."
          }
          disabled={
            !connected ||
            sending ||
            actionBusy
          }
          onChange={(event) =>
            updateDraft(event.target.value)
          }
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event?.preventDefault();

              handleSend();
            }
          }}
        />

        <button
          type="submit"
          className="send-button"
          aria-label={
            editingMessage
              ? "Save edited message"
              : "Send message"
          }
          disabled={!canSubmit}
        >
          {sending ? (
            <LoaderCircle
              size={21}
              className="spinner"
            />
          ) : editingMessage ? (
            <Check size={23} />
          ) : (
            <Send size={21} />
          )}
        </button>
      </form>

      {/* CONFIRMATION DIALOG */}

      {confirmation && (
        <div
          className="cf-confirm-backdrop"
          onClick={() => {
            if (!actionBusy) {
              setConfirmation(null);
            }
          }}
        >
          <div
            className="cf-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="cf-confirm-title"
            aria-describedby="cf-confirm-description"
            onClick={(event) =>
              event.stopPropagation()
            }
          >
            <div className="cf-confirm-icon">
              <Trash2 size={26} />
            </div>

            <h3 id="cf-confirm-title">
              {confirmation.title}
            </h3>

            <p id="cf-confirm-description">
              {confirmation.description}
            </p>

            <div className="cf-confirm-actions">
              <button
                type="button"
                className="cf-cancel-button"
                disabled={actionBusy}
                autoFocus
                onClick={() =>
                  setConfirmation(null)
                }
              >
                Cancel
              </button>

              <button
                type="button"
                className="cf-danger-button"
                disabled={actionBusy}
                onClick={confirmAction}
              >
                {actionBusy ? (
                  <LoaderCircle
                    size={17}
                    className="spinner"
                  />
                ) : (
                  confirmation.label
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
