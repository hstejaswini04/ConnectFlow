import { useState } from "react";
import { createPortal } from "react-dom";

import { Settings } from "lucide-react";

import ProfileModal from "./ProfileModal.jsx";

import "../styles/settings-button.css";

export default function ProfileSettingsButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="icon-button cf-settings-button"
        title="Profile settings"
        aria-label="Open profile settings"
        onClick={() => setOpen(true)}
      >
        <Settings size={20} />
      </button>

      {open &&
        createPortal(
          <ProfileModal
            onClose={() => setOpen(false)}
          />,
          document.body
        )}
    </>
  );
}