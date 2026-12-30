
import { Reply } from "lucide-react";
import useSwipeReply from "../hooks/useSwipeReply";

import "../styles/swipe-reply.css";

export default function SwipeableMessage({
  children,
  onReply,
  disabled = false,
}) {
  const {
    offset,
    swiping,
    replyReady,
    swipeHandlers,
    swipeStyle,
  } = useSwipeReply({
    onReply,
    disabled,
  });

  return (
    <div
      className={
        `cf-swipe-message ${
          swiping ? "is-swiping" : ""
        }`
      }
    >
      {!disabled && (
        <div
          className={
            `cf-swipe-indicator ${
              replyReady ? "is-ready" : ""
            }`
          }
          style={{
            opacity: Math.min(offset / 45, 1),
            transform: `scale(${
              0.65 + Math.min(offset / 90, 1) * 0.35
            })`,
          }}
          aria-hidden="true"
        >
          <Reply size={19} />
        </div>
      )}

      <div
        className="cf-swipe-content"
        {...swipeHandlers}
        style={swipeStyle}
      >
        {children}
      </div>
    </div>
  );
}
