
import { useEffect, useRef } from "react";

import { getId } from "../services/chat.service";

const VALID_TYPES = new Set([
  "request",
  "accepted",
  "group",
]);

const isValidId = (value) =>
  typeof value === "string" &&
  /^[a-f0-9]{24}$/i.test(value);

export default function useMessageNotifications({
  socket,
  userId,
  activeId,
  addNotification,
}) {
  const activeIdRef = useRef(activeId);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    if (
      !socket ||
      !userId ||
      typeof addNotification !== "function"
    ) {
      return;
    }

    // INCOMING MESSAGE NOTIFICATIONS

    const handleNewMessage = (message) => {
      if (
        !message?._id ||
        message.deletedAt
      ) {
        return;
      }

      const senderId = getId(message.senderId);

      const conversationId = getId(
        message.conversationId
      );

      if (
        !senderId ||
        !conversationId ||
        senderId === userId
      ) {
        return;
      }

      const isActiveChat =
        activeIdRef.current === conversationId;

      const isVisible =
        document.visibilityState === "visible";

      if (isActiveChat && isVisible) {
        return;
      }

      const senderName =
        typeof message.senderId?.name === "string"
          ? message.senderId.name.slice(0, 80)
          : "Someone";

      addNotification({
        id: `message:${message._id}`,
        type: "message",
        title: "New message",
        message: `${senderName} sent you a message.`,
        conversationId,
        actionLabel: "Open chat",
        persistent: false,
      });
    };

    // CONNECTION AND GROUP NOTIFICATIONS

    const handleNotification = (item) => {
      if (
        !item ||
        !VALID_TYPES.has(item.type) ||
        typeof item.id !== "string" ||
        !item.id ||
        item.id.length > 200
      ) {
        return;
      }

      if (
        item.type === "group" &&
        !isValidId(item.conversationId)
      ) {
        return;
      }

      if (
        item.type !== "group" &&
        !isValidId(item.connectionId)
      ) {
        return;
      }

      addNotification({
        id: item.id,

        type: item.type,

        title: item.title || "Notification",

        message: item.message || "",

        conversationId:
          item.type === "group"
            ? item.conversationId
            : null,

        connectionId:
          item.type !== "group"
            ? item.connectionId
            : null,

        actionLabel:
          item.type === "group"
            ? "Open group"
            : item.type === "request"
              ? "View request"
              : "View contacts",

        persistent: false,
      });
    };

    // REGISTER SOCKET LISTENERS

    socket.on(
      "message:new",
      handleNewMessage
    );

    socket.on(
      "notification:new",
      handleNotification
    );

    // CLEANUP

    return () => {
      socket.off(
        "message:new",
        handleNewMessage
      );

      socket.off(
        "notification:new",
        handleNotification
      );
    };
  }, [
    socket,
    userId,
    addNotification,
  ]);
}
