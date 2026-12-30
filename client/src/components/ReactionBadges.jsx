
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

import {
  groupReactions,
} from "../services/reaction.service";

import "../styles/reaction-badges.css";

export default function ReactionBadges({
  reactions = [],
  currentUserId,
  members = [],
}) {
  const [activeEmoji, setActiveEmoji] = useState(null);
  const containerRef = useRef(null);

  const groups = groupReactions(
    reactions,
    currentUserId
  );

  const activeGroup = groups.find(
    (group) => group.emoji === activeEmoji
  );

  const getUserName = (userId) => {
    if (String(userId) === String(currentUserId)) {
      return "You";
    }

    const member = members.find((item) => {
      const user = item.userId || item;

      return String(
        user._id || user.id || user
      ) === String(userId);
    });

    const user = member?.userId || member;

    return user?.name || "Participant";
  };

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setActiveEmoji(null);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setActiveEmoji(null);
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
  }, []);

  if (!groups.length) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      className="cf-reaction-badges"
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {groups.map((group) => (
        <button
          key={group.emoji}
          type="button"
          className={`cf-reaction-badge ${
            group.reactedByMe ? "is-mine" : ""
          }`}
          aria-label={`${group.emoji}, ${group.count} reactions`}
          aria-expanded={
            activeEmoji === group.emoji
          }
          onClick={() =>
            setActiveEmoji((previous) =>
              previous === group.emoji
                ? null
                : group.emoji
            )
          }
        >
          <span>{group.emoji}</span>

          <span className="cf-reaction-count">
            {group.count}
          </span>
        </button>
      ))}

      {activeGroup && (
        <section
          className="cf-reaction-details"
          aria-label="Reaction participants"
        >
          <div className="cf-reaction-details-header">
            <span>
              {activeGroup.emoji}{" "}
              {activeGroup.count}{" "}
              {activeGroup.count === 1
                ? "reaction"
                : "reactions"}
            </span>

            <button
              type="button"
              aria-label="Close reaction details"
              onClick={() => setActiveEmoji(null)}
            >
              <X size={16} />
            </button>
          </div>

          <div className="cf-reaction-users">
            {activeGroup.userIds.map((userId) => (
              <div
                key={userId}
                className="cf-reaction-user"
              >
                <span className="cf-reaction-user-avatar">
                  {getUserName(userId)
                    .charAt(0)
                    .toUpperCase()}
                </span>

                <span>{getUserName(userId)}</span>

                <span className="cf-reaction-user-emoji">
                  {activeGroup.emoji}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
