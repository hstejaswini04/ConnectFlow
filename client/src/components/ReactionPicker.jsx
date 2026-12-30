
import { useEffect, useRef, useState } from "react";

import {
  Plus,
  Minus,
  X,
} from "lucide-react";

import {
  QUICK_REACTIONS,
  ALL_REACTIONS,
} from "../services/reaction.service";

import "../styles/reaction-picker.css";

export default function ReactionPicker({
  selectedReaction = null,
  onSelect,
  onClose,
  disabled = false,
}) {
  const [expanded, setExpanded] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const containerRef = useRef(null);
  const pendingRef = useRef(false);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        !pendingRef.current &&
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        onClose?.();
      }
    };

    const handleKeyDown = (event) => {
      if (
        event.key === "Escape" &&
        !pendingRef.current
      ) {
        onClose?.();
      }
    };

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    document.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );

      document.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [onClose]);

  const handleSelect = async (emoji) => {
    if (
      disabled ||
      pendingRef.current ||
      typeof onSelect !== "function"
    ) {
      return;
    }

    pendingRef.current = true;
    setPending(true);
    setError("");

    try {
      await onSelect(
        selectedReaction === emoji
          ? null
          : emoji
      );

      onClose?.();
    } catch {
      setError(
        "Unable to update reaction. Try again."
      );
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };

  const emojis = expanded
    ? ALL_REACTIONS
    : QUICK_REACTIONS;

  return (
    <div
      ref={containerRef}
      className={`cf-reaction-picker ${
        expanded ? "is-expanded" : ""
      }`}
      role="group"
      aria-label="Message reactions"
      aria-busy={pending}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {expanded && (
        <div className="cf-reaction-heading">
          <span>Choose a reaction</span>

          <button
            type="button"
            aria-label="Close reaction picker"
            disabled={pending}
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="cf-reaction-options">
        {emojis.map((emoji) => (
          <button
            key={emoji}
            type="button"
            className={`cf-reaction-option ${
              selectedReaction === emoji
                ? "is-selected"
                : ""
            }`}
            aria-label={`React with ${emoji}`}
            aria-pressed={
              selectedReaction === emoji
            }
            disabled={disabled || pending}
            onClick={() => handleSelect(emoji)}
          >
            {emoji}
          </button>
        ))}

        {!expanded && (
          <button
            type="button"
            className="cf-reaction-expand"
            aria-label="More reactions"
            disabled={disabled || pending}
            onClick={() => setExpanded(true)}
          >
            <Plus size={19} />
          </button>
        )}
      </div>

      {selectedReaction && expanded && (
        <button
          type="button"
          className="cf-reaction-remove"
          disabled={disabled || pending}
          onClick={() => handleSelect(null)}
        >
          <Minus size={15} />
          Remove reaction
        </button>
      )}

      {error && (
        <p
          className="cf-reaction-error"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
}
