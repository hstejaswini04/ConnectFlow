import { useState } from "react";
import { UsersRound } from "lucide-react";

const colors = [
  "#267e75",
  "#5367a0",
  "#98638e",
  "#98733e",
  "#496c9e",
  "#8766ad",
];

export default function Avatar({
  user,
  name,
  avatar,
  size = 44,
  online = false,
  group = false,
}) {
  const [failedImage, setFailedImage] = useState("");

  const displayName =
    name || user?.name || user?.username || "User";

  const imageSource = avatar || user?.avatar || "";

  const validImage =
    typeof imageSource === "string" &&
    imageSource.length <= 140000 &&
    /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(
      imageSource
    );

  const showImage =
    !group &&
    validImage &&
    failedImage !== imageSource;

  const initials = displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join("");

  const colorIndex =
    Array.from(displayName).reduce(
      (sum, char) => sum + char.charCodeAt(0),
      0
    ) % colors.length;

  return (
    <div
      className="chat-avatar"
      style={{
        width: size,
        height: size,
        background: colors[colorIndex],
        fontSize: size * 0.34,
        position: "relative",
        flexShrink: 0,
      }}
      aria-label={displayName}
    >
      {group ? (
        <UsersRound size={size * 0.46} />
      ) : showImage ? (
        <img
          src={imageSource}
          alt={`${displayName}'s profile`}
          draggable={false}
          onError={() => setFailedImage(imageSource)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            borderRadius: "50%",
            display: "block",
          }}
        />
      ) : (
        initials || "U"
      )}

      {online && (
        <span
          className="avatar-online"
          aria-label="Online"
        />
      )}
    </div>
  );
}