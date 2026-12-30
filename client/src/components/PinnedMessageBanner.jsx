import { useState } from "react";

import {
  Pin,
  PinOff,
  ChevronDown,
  ChevronUp,
  X,
} from "lucide-react";

import {
  getPinPreview,
} from "../services/messagePin.service";

import "../styles/pinned-messages.css";

export default function PinnedMessageBanner({
  pins = [],
  busy = false,
  error = "",
  canModify = true,
  onJump,
  onUnpin,
  onDismissError,
}) {
  const [expanded, setExpanded] = useState(false);

  if (!pins.length && !error) {
    return null;
  }

  const latest = pins[0];

  return (
    <div className="cf-pinned-messages">
      {error && (
        <div className="cf-pin-error" role="alert">
          <span>{error}</span>

          <button
            type="button"
            aria-label="Dismiss error"
            onClick={onDismissError}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {latest && (
        <div className="cf-pin-banner">
          <button
            type="button"
            className="cf-pin-preview"
            onClick={() => onJump?.(latest.messageId)}
          >
            <div className="cf-pin-icon">
              <Pin size={18} />
            </div>

            <div className="cf-pin-text">
              <strong>
                Pinned {pins.length === 1
                  ? "message"
                  : `messages (${pins.length})`}
              </strong>

              <span>{getPinPreview(latest)}</span>
            </div>
          </button>

          <button
            type="button"
            className="cf-pin-expand"
            aria-label="Show pinned messages"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded
              ? <ChevronUp size={19} />
              : <ChevronDown size={19} />}
          </button>
        </div>
      )}

      {expanded && pins.length > 0 && (
        <div className="cf-pin-list">
          {pins.map((pin) => (
            <div
              className="cf-pin-list-item"
              key={pin.messageId}
            >
              <button
                type="button"
                className="cf-pin-list-preview"
                onClick={() => {
                  setExpanded(false);
                  onJump?.(pin.messageId);
                }}
              >
                <strong>
                  {pin.message?.senderId?.name ||
                    "Pinned message"}
                </strong>

                <span>{getPinPreview(pin)}</span>
              </button>

              {canModify && (
                <button
                  type="button"
                  className="cf-pin-unpin"
                  title="Unpin message"
                  aria-label="Unpin message"
                  disabled={busy}
                  onClick={() =>
                    onUnpin?.(pin.messageId)
                  }
                >
                  <PinOff size={17} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}