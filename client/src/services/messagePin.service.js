import api from "../api/axios";

const validateId = (id) => {
  if (!/^[a-f0-9]{24}$/i.test(String(id))) {
    throw new Error("Invalid message or conversation ID.");
  }
};

export const getMessagePins = async (
  conversationId,
  options = {}
) => {
  validateId(conversationId);

  const { data } = await api.get(
    `/messages/${conversationId}/pins`,
    {
      signal: options.signal,
    }
  );

  if (!Array.isArray(data.pins)) {
    throw new Error("Invalid pinned message response.");
  }

  return data.pins;
};

export const updateMessagePin = async (
  conversationId,
  messageId,
  pinned
) => {
  validateId(conversationId);
  validateId(messageId);

  if (typeof pinned !== "boolean") {
    throw new Error("Invalid pin action.");
  }

  const { data } = await api.patch(
    `/messages/${conversationId}/pins/${messageId}`,
    { pinned }
  );

  if (!Array.isArray(data.pins)) {
    throw new Error("Invalid pinned message response.");
  }

  return data.pins;
};

export const getPinPreview = (pin) => {
  const message = pin?.message;

  if (!message) {
    return "Message unavailable";
  }

  if (message.content?.trim()) {
    return message.content.trim();
  }

  if (message.type === "media") {
    return "Media attachment";
  }

  return "Pinned message";
};

export const getPinError = (error) => {
  if (error?.response?.status === 409) {
    return error.response.data?.message ||
      "Maximum five pinned messages allowed.";
  }

  if (error?.response?.status === 403) {
    return "You cannot modify pins in this conversation.";
  }

  if (error?.response?.status === 404) {
    return "This message is no longer available.";
  }

  return error?.response?.data?.message ||
    "Unable to update pinned messages. Please try again.";
};