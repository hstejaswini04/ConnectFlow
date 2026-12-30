
import { useEffect, useState } from "react";

import {
  MessageCircle,
  UserPlus,
  UserCheck,
  UsersRound,
  Bell,
  X,
} from "lucide-react";

import "../styles/notifications.css";

const AUTO_DISMISS_MS = 6000;

const notificationIcons = {
  message: MessageCircle,
  request: UserPlus,
  accepted: UserCheck,
  group: UsersRound,
};

function NotificationItem({
  item,
  onDismiss,
  onOpen,
}) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  const Icon =
    notificationIcons[item.type] || Bell;

  useEffect(() => {
    if (
      hovered ||
      focused ||
      item.persistent
    ) {
      return;
    }

    const timer = setTimeout(() => {
      onDismiss?.(item.id);
    }, AUTO_DISMISS_MS);

    return () => clearTimeout(timer);
  }, [
    item.id,
    item.persistent,
    hovered,
    focused,
    onDismiss,
  ]);

  return (
    <article
      className={
        `cf-notification cf-notification-${item.type}`
      }
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (
          !event.currentTarget.contains(
            event.relatedTarget
          )
        ) {
          setFocused(false);
        }
      }}
    >
      <div className="cf-notification-icon">
        <Icon size={22} />
      </div>

      <div className="cf-notification-content">
        <strong>{item.title}</strong>

        <p>{item.message}</p>

        {item.actionLabel && (
          <button
            type="button"
            className="cf-notification-action"
            onClick={() => onOpen?.(item)}
          >
            {item.actionLabel}
          </button>
        )}
      </div>

      <button
        type="button"
        className="cf-notification-close"
        aria-label="Dismiss notification"
        onClick={() => onDismiss?.(item.id)}
      >
        <X size={17} />
      </button>
    </article>
  );
}

export default function NotificationToast({
  notifications = [],
  onDismiss,
  onOpen,
}) {
  return (
    <div
      className="cf-notification-stack"
      aria-live="polite"
      aria-relevant="additions"
    >
      {notifications.slice(0, 3).map((item) => (
        <NotificationItem
          key={item.id}
          item={item}
          onDismiss={onDismiss}
          onOpen={onOpen}
        />
      ))}
    </div>
  );
}
