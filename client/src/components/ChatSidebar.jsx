import { Pin } from "lucide-react";

import { useState } from "react";

import {
  MessagesSquare,
  Search,
  UserPlus,
  UsersRound,
  LogOut,
  MessageCircle,
  RefreshCw,
} from "lucide-react";

import Avatar from "./Avatar";
import InviteModal from "./InviteModal.jsx";
import ProfileSettingsButton from "./ProfileSettingsButton.jsx";

import {
  getChatName,
  getOtherMember,
  getId,
  formatTime,
} from "../services/chat.service";

import "../styles/sidebar-actions.css";
import "../styles/invite-sidebar.css";

export default function ChatSidebar({
  user,
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onNewGroup,
  onLogout,
  onRefresh,
  onlineUsers = [],
  loading,
  notificationBell,
}) {
  const [showInvite, setShowInvite] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");

  const unreadCount = conversations.reduce(
    (total, chat) =>
      total + (Number(chat.unreadCount) || 0),
    0
  );

  const filtered = conversations.filter((chat) => {
    const name = getChatName(chat, user.id);

    const matchesQuery = name
      .toLowerCase()
      .includes(query.trim().toLowerCase());

    const matchesFilter =
      filter === "all" ||
      (filter === "unread" && chat.unreadCount > 0) ||
      (filter === "groups" && chat.type === "group");

    return matchesQuery && matchesFilter;
  }).sort((first, second) => {
    const firstPin = first.pinnedAt
      ? new Date(first.pinnedAt).getTime()
      : 0;

    const secondPin = second.pinnedAt
      ? new Date(second.pinnedAt).getTime()
      : 0;

    return (
      secondPin - firstPin ||
      new Date(second.lastMessageAt || 0).getTime() -
      new Date(first.lastMessageAt || 0).getTime()
    );
  });

  return (
    <aside className="chat-sidebar">
      <div className="sidebar-brand cf-sidebar-brand">
        <div className="brand-icon">
          <MessagesSquare size={24} />
        </div>

        <span className="cf-brand-name">
          Connect<span className="accent">Flow</span>
        </span>

        <div className="cf-sidebar-notifications">
          {notificationBell}
        </div>
      </div>

      <div className="sidebar-heading">
        <div>
          <h2>Messages</h2>
          <p>Stay connected.</p>
        </div>

        <div className="sidebar-actions">
          <button
            type="button"
            className="icon-button"
            title="Refresh conversations"
            aria-label="Refresh conversations"
            onClick={onRefresh}
            disabled={loading}
          >
            <RefreshCw
              size={18}
              className={loading ? "cf-refreshing" : ""}
            />
          </button>
        </div>
      </div>

      <div className="cf-sidebar-quick-actions">
        <button
          type="button"
          className="cf-quick-action cf-add-people"
          onClick={onNewChat}
        >
          <UserPlus size={19} />
          <span>Add People</span>
        </button>

        <button
          type="button"
          className="cf-quick-action cf-new-group"
          onClick={onNewGroup}
        >
          <UsersRound size={19} />
          <span>New Group</span>
        </button>

        <button
          type="button"
          className="cf-quick-action cf-invite-friends"
          onClick={() => setShowInvite(true)}
          aria-haspopup="dialog"
          aria-expanded={showInvite}
        >
          <UsersRound size={17} />
          <span>Invite Friends</span>
        </button>
      </div>

      <div className="chat-search">
        <Search size={18} />

        <input
          placeholder="Search conversations"
          aria-label="Search conversations"
          value={query}
          onChange={(event) =>
            setQuery(event.target.value)
          }
        />
      </div>

      <div className="chat-filters">
        {["all", "unread", "groups"].map((item) => (
          <button
            type="button"
            key={item}
            className={filter === item ? "active" : ""}
            aria-pressed={filter === item}
            onClick={() => setFilter(item)}
          >
            {item === "all"
              ? "All chats"
              : item[0].toUpperCase() + item.slice(1)}

            {item === "unread" && unreadCount > 0 && (
              <span className="cf-filter-count">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </button>
        ))}
      </div>

      <div
        className="conversation-list"
        aria-busy={Boolean(loading)}
      >
        {loading && conversations.length === 0 && (
          <p className="list-status">
            Loading conversations...
          </p>
        )}

        {!loading && filtered.length === 0 && (
          <div className="empty-conversations">
            <MessageCircle size={35} />

            <h3>No conversations found</h3>

            <p>
              {query || filter !== "all"
                ? "Try changing your search."
                : "Connect with someone to start chatting."}
            </p>

            {!query && filter === "all" && (
              <button
                type="button"
                className="text-button"
                onClick={onNewChat}
              >
                Add People
              </button>
            )}
          </div>
        )}

        {filtered.map((chat) => {
          const name = getChatName(chat, user.id);
          const other = getOtherMember(chat, user.id);

          return (
            <button
              type="button"
              key={chat._id}
              className={`conversation-item ${
                activeId === chat._id ? "selected" : ""
              }`}
              aria-current={
                activeId === chat._id ? "true" : undefined
              }
              onClick={() => onSelect(chat._id)}
            >
              <Avatar
                name={name}
                user={other}
                group={chat.type === "group"}
                online={
                  chat.type === "private" &&
                  onlineUsers.includes(getId(other))
                }
              />

              <div className="conversation-info">
                <div className="conversation-top">
                  <strong>{name}</strong>

                  {chat.pinnedAt && (
                    <Pin
                      size={14}
                      className="cf-chat-pin"
                      aria-label="Pinned chat"
                      style={{
                        color: "var(--accent)",
                        flexShrink: 0,
                        marginRight: "auto",
                        transform: "rotate(35deg)"
                      }}
                    />
                  )}

                  <span>
                    {formatTime(
                      chat.lastMessage?.createdAt
                    )}
                  </span>
                </div>

                <div className="conversation-bottom">
                  <p>
                    {chat.lastMessage?.deletedAt
  ? "Message deleted"
  : chat.lastMessage?.content ||
    (chat.lastMessage?.type === "media"
      ? "Attachment"
      : "Start a conversation")}
                  </p>

                  {chat.unreadCount > 0 && (
                    <span className="unread-badge">
                      {chat.unreadCount > 99
                        ? "99+"
                        : chat.unreadCount}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="sidebar-profile">
        <Avatar user={user} size={44} />

        <div className="profile-info">
          <strong title={user.name}>
            {user.name}
          </strong>

          <span title={`@${user.username}`}>
            @{user.username}
          </span>
        </div>

        <div className="sidebar-profile-actions">
          <ProfileSettingsButton />

          <button
            type="button"
            className="icon-button logout-button"
            title="Sign out"
            aria-label="Sign out"
            onClick={onLogout}
          >
            <LogOut size={20} />
          </button>
        </div>
      </div>

      {showInvite && (
        <InviteModal
          key={user.id || user._id}
          user={user}
          onClose={() => setShowInvite(false)}
        />
      )}
    </aside>
  );
}
