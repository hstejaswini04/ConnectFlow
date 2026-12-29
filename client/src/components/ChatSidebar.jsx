import { useState } from "react";

import {
  MessagesSquare,
  Search,
  SquarePen,
  UsersRound,
  LogOut,
  MessageCircle,
  RefreshCw,
} from "lucide-react";

import Avatar from "./Avatar";

import ProfileSettingsButton from "./ProfileSettingsButton.jsx";

import {
  getChatName,
  getOtherMember,
  getId,
  formatTime,
} from "../services/chat.service";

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
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");

  const filtered = conversations.filter((chat) => {
    const name = getChatName(chat, user.id);

    const matchesQuery = name
      .toLowerCase()
      .includes(query.toLowerCase());

    const matchesFilter =
      filter === "all" ||
      (filter === "unread" && chat.unreadCount > 0) ||
      (filter === "groups" && chat.type === "group");

    return matchesQuery && matchesFilter;
  });

  return (
    <aside className="chat-sidebar">
      <div className="sidebar-brand">
        <div className="brand-icon">
          <MessagesSquare size={24} />
        </div>

        <span>
          Connect<span className="accent">Flow</span>
        </span>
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
            title="New message"
            aria-label="New message"
            onClick={onNewChat}
          >
            <SquarePen size={19} />
          </button>

          <button
            type="button"
            className="icon-button"
            title="Create group"
            aria-label="Create group"
            onClick={onNewGroup}
          >
            <UsersRound size={19} />
          </button>

          <button
            type="button"
            className="icon-button"
            title="Refresh conversations"
            aria-label="Refresh conversations"
            onClick={onRefresh}
          >
            <RefreshCw size={17} />
          </button>
        </div>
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
            onClick={() => setFilter(item)}
          >
            {item[0].toUpperCase() + item.slice(1)}
          </button>
        ))}
      </div>

      <div className="conversation-list">
        {loading && (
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
                : "Start a conversation with someone."}
            </p>

            {!query && filter === "all" && (
              <button
                type="button"
                className="text-button"
                onClick={onNewChat}
              >
                Start chatting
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
              className={
                `conversation-item ${
                  activeId === chat._id ? "selected" : ""
                }`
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
                        "Start a conversation"}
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

      {/* SIDEBAR PROFILE */}

      <div className="sidebar-profile">
        <Avatar
          user={user}
          size={44}
        />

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
    </aside>
  );
}