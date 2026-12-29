import ConnectionsModal from "./ConnectionsModal.jsx";

import GroupChatModal from "./GroupChatModal.jsx";

import {
  createPrivateChat,
} from "../services/chat.service.js";

export default function NewChatModal({
  mode,
  onClose,
  onCreated,
  onChanged,
  socket,
}) {
  if (mode === "group") {
    return (
      <GroupChatModal
        onClose={onClose}
        onCreated={onCreated}
        socket={socket}
      />
    );
  }

  const handleStartChat = async (userId) => {
    const conversation =
      await createPrivateChat(userId);

    await onCreated(conversation);
  };

  return (
    <ConnectionsModal
      onClose={onClose}
      onStartChat={handleStartChat}
      onChanged={onChanged}
      socket={socket}
    />
  );
}