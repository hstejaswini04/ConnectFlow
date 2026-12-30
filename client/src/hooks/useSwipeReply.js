
import { useRef, useState } from "react";

const REPLY_THRESHOLD = 65;
const MAX_DISTANCE = 90;
const DIRECTION_THRESHOLD = 10;

export default function useSwipeReply({
  onReply,
  disabled = false,
}) {
  const gestureRef = useRef(null);
  const [offset, setOffset] = useState(0);
  const [swiping, setSwiping] = useState(false);

  const reset = () => {
    gestureRef.current = null;
    setOffset(0);
    setSwiping(false);
  };

  const onPointerDown = (event) => {
    if (
      disabled ||
      !event.isPrimary ||
      event.button !== 0 ||
      event.target.closest(
        "button, a, input, textarea, video, audio"
      )
    ) {
      return;
    }

    gestureRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      distance: 0,
      direction: null,
    };
  };

  const onPointerMove = (event) => {
    const gesture = gestureRef.current;

    if (
      !gesture ||
      gesture.pointerId !== event.pointerId
    ) {
      return;
    }

    if (disabled) {
      reset();
      return;
    }

    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;

    if (!gesture.direction) {
      if (
        Math.abs(dx) < DIRECTION_THRESHOLD &&
        Math.abs(dy) < DIRECTION_THRESHOLD
      ) {
        return;
      }

      if (Math.abs(dy) >= Math.abs(dx)) {
        reset();
        return;
      }

      if (dx < 0) {
        reset();
        return;
      }

      gesture.direction = "horizontal";

      event.currentTarget.setPointerCapture(
        event.pointerId
      );

      setSwiping(true);
    }

    gesture.distance = Math.min(
      MAX_DISTANCE,
      Math.max(0, dx)
    );

    setOffset(gesture.distance);
  };

  const onPointerUp = (event) => {
    const gesture = gestureRef.current;

    if (
      !gesture ||
      gesture.pointerId !== event.pointerId
    ) {
      return;
    }

    const shouldReply =
      !disabled &&
      gesture.direction === "horizontal" &&
      gesture.distance >= REPLY_THRESHOLD;

    reset();

    if (
      event.currentTarget.hasPointerCapture(
        event.pointerId
      )
    ) {
      event.currentTarget.releasePointerCapture(
        event.pointerId
      );
    }

    if (shouldReply) {
      onReply?.();
    }
  };

  const onPointerCancel = () => {
    reset();
  };

  const onPointerLeave = () => {
    if (
      gestureRef.current?.direction !== "horizontal"
    ) {
      reset();
    }
  };

  return {
    offset,
    swiping,
    replyReady: offset >= REPLY_THRESHOLD,

    swipeHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onPointerLeave,
      onLostPointerCapture: reset,
    },

    swipeStyle: {
      touchAction: "pan-y",
      transform: `translateX(${offset}px)`,
      transition: swiping
        ? "none"
        : "transform 180ms ease-out",
      userSelect: swiping ? "none" : undefined,
    },
  };
}
