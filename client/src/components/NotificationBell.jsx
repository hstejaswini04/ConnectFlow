
import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Bell,
  MessageCircle,
  UserPlus,
  UserCheck,
  UsersRound,
  CheckCheck,
  Trash2,
  X,
} from "lucide-react";

import "../styles/notification-bell.css";

const notificationIcons = {
  message: MessageCircle,
  request: UserPlus,
  accepted: UserCheck,
  group: UsersRound,
};

function formatNotificationTime(value) {
  const timestamp = new Date(value).getTime();

  if (!Number.isFinite(timestamp)) {
    return "";
  }

  const minutes = Math.max(
    0,
    Math.floor((Date.now() - timestamp) / 60000)
  );

  if (minutes < 1) return "Just now";

  if (minutes < 60) {
    return `${minutes} min ago`;
  }

  if (minutes < 1440) {
    return `${Math.floor(minutes / 60)} hr ago`;
  }

  return new Date(value).toLocaleDateString();
}

export default function NotificationBell({
  notifications = [],
  unreadCount = 0,
  onMarkAsRead,
  onMarkAllAsRead,
  onRemove,
  onClear,
  onOpen,
}) {
  const [open, setOpen] = useState(false);

  const containerRef = useRef(null);
  const bellRef = useRef(null);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event) => {
      if (
        !containerRef.current?.contains(
          event.target
        )
      ) {
        setOpen(false);
      }
    };

    const handleKey = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        bellRef.current?.focus();
      }
    };

    document.addEventListener(
      "pointerdown",
      handleOutside
    );

    document.addEventListener(
      "keydown",
      handleKey
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutside
      );

      document.removeEventListener(
        "keydown",
        handleKey
      );
    };
  }, [open]);

  const handleOpenNotification = (item) => {
    onMarkAsRead?.(item.id);

    setOpen(false);

    onOpen?.(item);
  };

  const handleClear = () => {
    if (
      window.confirm(
        "Clear all notification history?"
      )
    ) {
      onClear?.();
    }
  };

  return (
    <div
      className="cf-bell-container"
      ref={containerRef}
    >
      <button
        ref={bellRef}
        type="button"
        className="cf-bell-button"
        aria-label={
          `Notifications, ${unreadCount} unread`
        }
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Bell size={21} />

        {unreadCount > 0 && (
          <span className="cf-bell-count">
            {unreadCount > 99
              ? "99+"
              : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section
          className="cf-notification-panel"
          aria-label="Notification history"
        >
          <header className="cf-panel-header">
            <div>
              <h3>Notifications</h3>

              <span>
                {unreadCount} unread
              </span>
            </div>

            <button
              type="button"
              className="cf-panel-icon-button"
              title="Close notifications"
              aria-label="Close notifications"
              onClick={() => {
                setOpen(false);
                bellRef.current?.focus();
              }}
            >
              <X size={19} />
            </button>
          </header>

          {notifications.length > 0 && (
            <div className="cf-panel-toolbar">
              <button
                type="button"
                onClick={onMarkAllAsRead}
                disabled={!unreadCount}
              >
                <CheckCheck size={15} />
                Mark all as read
              </button>
            </div>
          )}

          <div className="cf-panel-list">
            {notifications.length === 0 ? (
              <div className="cf-panel-empty">
                <Bell size={34} />

                <h4>You're all caught up</h4>

                <p>
                  New notifications will appear here.
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const Icon =
                  notificationIcons[item.type] ||
                  Bell;

                return (
                  <div
                    key={item.id}
                    className={
                      `cf-panel-item ${
                        item.read ? "" : "is-unread"
                      } cf-panel-${item.type}`
                    }
                  >
                    <button
                      type="button"
                      className="cf-panel-item-main"
                      onClick={() =>
                        handleOpenNotification(item)
                      }
                    >
                      <span className="cf-panel-item-icon">
                        <Icon size={19} />
                      </span>

                      <span className="cf-panel-item-content">
                        <strong>{item.title}</strong>

                        <span>{item.message}</span>

                        <small>
                          {formatNotificationTime(
                            item.createdAt
                          )}
                        </small>
                      </span>

                      {!item.read && (
                        <span
                          className="cf-panel-unread-dot"
                          aria-label="Unread"
                        />
                      )}
                    </button>

                    <button
                      type="button"
                      className="cf-panel-remove"
                      aria-label={
                        `Remove ${item.title}`
                      }
                      onClick={() =>
                        onRemove?.(item.id)
                      }
                    >
                      <X size={14} />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {notifications.length > 0 && (
            <footer className="cf-panel-footer">
              <button
                type="button"
                onClick={handleClear}
              >
                <Trash2 size={14} />
                Clear notification history
              </button>
            </footer>
          )}
        </section>
      )}
    </div>
  );
}
