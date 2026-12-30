
import { useEffect, useRef, useState } from "react";
import { SmilePlus } from "lucide-react";

import ReactionPicker from "./ReactionPicker";
import ReactionBadges from "./ReactionBadges";

import {
  setMessageReaction,
  removeMessageReaction,
  getMessageReactions,
} from "../services/reaction.service";

import "../styles/message-reactions.css";

export default function MessageReactionControls({
  message,
  userId,
  members = [],
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [reactions, setReactions] = useState(
    message.reactions || []
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const requestRef = useRef(null);

  useEffect(() => {
    if (Array.isArray(message.reactions)) {
      setReactions(message.reactions);
    }
  }, [message.reactions]);

  useEffect(() => {
    if (disabled || message.deletedAt) {
      requestRef.current?.abort();
      setOpen(false);
      setLoading(false);
    }
  }, [disabled, message.deletedAt]);

  useEffect(() => {
    return () => {
      requestRef.current?.abort();
    };
  }, []);

  const selectedReaction =
    reactions.find(
      (reaction) =>
        String(reaction.userId) === String(userId)
    )?.emoji || null;

  const handleOpen = async () => {
    if (disabled || loading || message.deletedAt) {
      return;
    }

    if (open) {
      setOpen(false);
      return;
    }

    requestRef.current?.abort();

    const controller = new AbortController();
    requestRef.current = controller;

    setLoading(true);
    setError("");

    try {
      const result = await getMessageReactions(
        message._id,
        { signal: controller.signal }
      );

      if (!controller.signal.aborted) {
        setReactions(result);
        setOpen(true);
      }
    } catch {
      if (!controller.signal.aborted) {
        setError("Unable to load reactions.");
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setLoading(false);
      }
    }
  };

  const handleSelect = async (emoji) => {
    if (disabled || message.deletedAt) {
      throw new Error("Reaction unavailable.");
    }

    const result = emoji
      ? await setMessageReaction(message._id, emoji)
      : await removeMessageReaction(message._id);

    if (!result) {
      throw new Error("Invalid reaction response.");
    }

    setReactions((previous) => {
      const remaining = previous.filter(
        (reaction) =>
          String(reaction.userId) !== String(userId)
      );

      if (!result.emoji) {
        return remaining;
      }

      return [
        ...remaining,
        {
          userId: String(userId),
          emoji: result.emoji,
        },
      ];
    });
  };

  if (message.deletedAt) {
    return null;
  }

  return (
    <div className="cf-message-reactions">
      {!disabled && (
        <div className="cf-reaction-anchor">
          <button
            type="button"
            className="cf-add-reaction"
            title="React to message"
            aria-label="React to message"
            aria-expanded={open}
            disabled={loading}
            onClick={handleOpen}
          >
            <SmilePlus size={16} />
          </button>

          {open && (
            <ReactionPicker
              selectedReaction={selectedReaction}
              disabled={disabled}
              onSelect={handleSelect}
              onClose={() => setOpen(false)}
            />
          )}
        </div>
      )}

      <ReactionBadges
        reactions={reactions}
        currentUserId={userId}
        members={members}
      />

      {error && (
        <span
          className="cf-reaction-inline-error"
          role="alert"
        >
          {error}
        </span>
      )}
    </div>
  );
}
