
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

const MAX_HISTORY = 50;
const MAX_TOASTS = 3;
const MAX_SEEN_IDS = 500;

const VALID_TYPES = new Set([
  "message",
  "request",
  "accepted",
  "group",
]);

export default function useNotifications({
  userId,
  enabled = true,
} = {}) {
  const [notifications, setNotifications] =
    useState([]);

  const [toasts, setToasts] = useState([]);

  const seenIds = useRef(new Set());

  // RESET WHEN ACCOUNT CHANGES

  useEffect(() => {
    seenIds.current.clear();

    setNotifications([]);
    setToasts([]);
  }, [userId]);

  // RESPECT NOTIFICATION PREFERENCES

  useEffect(() => {
    if (!enabled) {
      setToasts([]);
    }
  }, [enabled]);

  // ADD NOTIFICATION

  const addNotification = useCallback(
    (notification) => {
      if (
        !userId ||
        !notification ||
        !VALID_TYPES.has(notification.type)
      ) {
        return false;
      }

      const id = String(
        notification.id || crypto.randomUUID()
      );

      if (seenIds.current.has(id)) {
        return false;
      }

      seenIds.current.add(id);

      while (
        seenIds.current.size > MAX_SEEN_IDS
      ) {
        const oldest =
          seenIds.current.values().next().value;

        seenIds.current.delete(oldest);
      }

      const item = {
        id,

        type: notification.type,

        title: String(
          notification.title || "Notification"
        ).slice(0, 100),

        message: String(
          notification.message || ""
        ).slice(0, 250),

        conversationId:
          notification.conversationId || null,

        connectionId:
          notification.connectionId || null,

        actionLabel:
          notification.actionLabel || "",

        persistent:
          Boolean(notification.persistent),

        createdAt: new Date().toISOString(),

        read: false,
      };

      setNotifications((previous) =>
        [item, ...previous].slice(0, MAX_HISTORY)
      );

      if (enabled) {
        setToasts((previous) =>
          [item, ...previous].slice(0, MAX_TOASTS)
        );
      }

      return true;
    },
    [userId, enabled]
  );

  // DISMISS POPUP

  const dismissToast = useCallback((id) => {
    setToasts((previous) =>
      previous.filter((item) => item.id !== id)
    );
  }, []);

  // MARK ONE AS READ

  const markAsRead = useCallback((id) => {
    setNotifications((previous) =>
      previous.map((item) =>
        item.id === id
          ? { ...item, read: true }
          : item
      )
    );
  }, []);

  // MARK EVERYTHING AS READ

  const markAllAsRead = useCallback(() => {
    setNotifications((previous) =>
      previous.map((item) => ({
        ...item,
        read: true,
      }))
    );
  }, []);

  // REMOVE NOTIFICATION

  const removeNotification = useCallback((id) => {
    setNotifications((previous) =>
      previous.filter((item) => item.id !== id)
    );

    setToasts((previous) =>
      previous.filter((item) => item.id !== id)
    );
  }, []);

  // CLEAR NOTIFICATION HISTORY

  const clearNotifications = useCallback(() => {
    setNotifications([]);
    setToasts([]);
  }, []);

  // UNREAD NOTIFICATION COUNT

  const unreadCount = notifications.reduce(
    (count, item) =>
      count + (item.read ? 0 : 1),
    0
  );

  return {
    notifications,
    toasts,
    unreadCount,

    addNotification,
    dismissToast,
    markAsRead,
    markAllAsRead,
    removeNotification,
    clearNotifications,
  };
}
