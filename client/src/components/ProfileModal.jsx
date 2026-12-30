import { useEffect, useRef, useState } from "react";

import {
  X,
  Settings,
  UserRound,
  ShieldCheck,
  Sun,
  Moon,
  Monitor,
  Bell,
  Check,
  LoaderCircle,
  Save,
  Camera,
  Upload,
  Trash2,
} from "lucide-react";

import Avatar from "./Avatar.jsx";
import { lazy as lazyCrop, Suspense as CropSuspense } from "react";
const AvatarCropModal = lazyCrop(() => import("./AvatarCropModal.jsx"));

import { useAuth } from "../context/AuthContext";

import {
  getProfile,
  updateProfile,
  updatePreferences,
  uploadProfilePicture,
  removeProfilePicture,
} from "../services/profile.service.js";

import "../styles/profile.css";
import "../styles/profile-avatar.css";

const ACCENTS = [
  { name: "Teal", value: "#38BFA9" },
  { name: "Blue", value: "#60A5FA" },
  { name: "Purple", value: "#A78BFA" },
  { name: "Pink", value: "#F472B6" },
  { name: "Amber", value: "#F59E0B" },
  { name: "Green", value: "#34D399" },
];

const THEMES = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
];

export default function ProfileModal({ onClose }) {
  const { user, setUser } = useAuth();

  const [name, setName] = useState(user.name || "");
  const [bio, setBio] = useState(user.bio || "");
  const [avatar, setAvatar] = useState(user.avatar || "");

  const [theme, setTheme] = useState(
    user.preferences?.theme || "dark"
  );

  const [accentColor, setAccentColor] = useState(
    user.preferences?.accentColor || "#38BFA9"
  );

  const [notifications, setNotifications] = useState(
    user.preferences?.notifications ?? true
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const saveLock = useRef(false);
  const fileInputRef = useRef(null);

  const [cropImage, setCropImage] = useState("");
  const cropUrlRef = useRef("");

  const closeCropEditor = () => {
    if (cropUrlRef.current) {
      URL.revokeObjectURL(cropUrlRef.current);
      cropUrlRef.current = "";
    }

    setCropImage("");
  };

  useEffect(() => {
    return () => {
      if (cropUrlRef.current) {
        URL.revokeObjectURL(cropUrlRef.current);
      }
    };
  }, []);

  const busy = saving || avatarBusy;
  const disabled = loading || busy || Boolean(cropImage);

  // LOAD CURRENT PROFILE

  useEffect(() => {
    let active = true;

    const loadProfile = async () => {
      try {
        const profile = await getProfile();

        if (!active) return;

        setName(profile.name || "");
        setBio(profile.bio || "");
        setAvatar(profile.avatar || "");

        setTheme(
          profile.preferences?.theme || "dark"
        );

        setAccentColor(
          profile.preferences?.accentColor ||
            "#38BFA9"
        );

        setNotifications(
          profile.preferences?.notifications ?? true
        );
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.message ||
              "Unable to load your profile."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadProfile();

    return () => {
      active = false;
    };
  }, []);

  // ESCAPE KEY

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (
        event.key === "Escape" &&
        !cropUrlRef.current &&
        !saveLock.current
      ) {
        onClose();
      }
    };

    window.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [onClose]);

  // UPLOAD PROFILE PICTURE

  const handleAvatarUpload = async (event) => {
    const file = event.target.files?.[0];

    event.target.value = "";

    if (!file || saveLock.current || loading) {
      return;
    }

    setError("");
    setSuccess("");

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!allowedTypes.includes(file.type)) {
      setError(
        "Please select a JPEG, PNG or WebP image."
      );

      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError(
        "Profile picture must not exceed 2 MB."
      );

      return;
    }

    closeCropEditor();

    const imageUrl = URL.createObjectURL(file);

    cropUrlRef.current = imageUrl;
    setCropImage(imageUrl);
  };

  const handleCroppedAvatar = async (file) => {
    if (saveLock.current) return;

    saveLock.current = true;
    setAvatarBusy(true);
    setError("");
    setSuccess("");

    try {
      const updatedUser =
        await uploadProfilePicture(file);

      setAvatar(updatedUser.avatar || "");
      setUser(updatedUser);

      closeCropEditor();

      setSuccess(
        "Profile picture updated successfully."
      );
    } catch (err) {
      throw new Error(
        err.response?.data?.message ||
          err.message ||
          "Unable to upload profile picture."
      );
    } finally {
      saveLock.current = false;
      setAvatarBusy(false);
    }
  };

  // REMOVE PROFILE PICTURE

  const handleAvatarRemove = async () => {
    if (
      saveLock.current ||
      loading ||
      !avatar
    ) {
      return;
    }

    const confirmed = window.confirm(
      "Remove your profile picture?"
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    saveLock.current = true;
    setAvatarBusy(true);

    try {
      const updatedUser =
        await removeProfilePicture();

      setAvatar(updatedUser.avatar || "");
      setUser(updatedUser);

      setSuccess(
        "Profile picture removed successfully."
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to remove profile picture."
      );
    } finally {
      saveLock.current = false;
      setAvatarBusy(false);
    }
  };

  // SAVE PROFILE AND PREFERENCES

  const handleSave = async (event) => {
    event.preventDefault();

    if (saveLock.current || loading) return;

    setError("");
    setSuccess("");

    const cleanName = name.trim();
    const cleanBio = bio.trim();

    if (
      cleanName.length < 2 ||
      cleanName.length > 50
    ) {
      setError(
        "Display name must contain 2-50 characters."
      );

      return;
    }

    if (cleanBio.length > 160) {
      setError(
        "Bio cannot exceed 160 characters."
      );

      return;
    }

    saveLock.current = true;
    setSaving(true);

    let profileSaved = false;

    try {
      const updatedProfile = await updateProfile({
        name: cleanName,
        bio: cleanBio,
      });

      setUser(updatedProfile);
      profileSaved = true;

      const updatedUser = await updatePreferences({
        theme,
        accentColor,
        notifications,
      });

      setUser(updatedUser);

      setName(updatedUser.name);
      setBio(updatedUser.bio || "");
      setAvatar(updatedUser.avatar || "");

      setSuccess(
        "Your profile and preferences have been saved."
      );
    } catch (err) {
      const message =
        err.response?.data?.message ||
        "Please try again.";

      setError(
        profileSaved
          ? `Profile saved, but preferences could not be saved. ${message}`
          : `Unable to save profile. ${message}`
      );
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };

  return (
    <div
      className="cf-profile-overlay"
      onClick={(event) => {
        if (
          event.target === event.currentTarget &&
          !saveLock.current &&
          !cropUrlRef.current
        ) {
          onClose();
        }
      }}
    >
      <section
        className="cf-profile-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-title"
      >
        {/* HEADER */}

        <header className="cf-profile-header">
          <div className="cf-profile-heading">
            <div className="cf-profile-heading-icon">
              <Settings size={24} />
            </div>

            <div>
              <h2 id="profile-title">
                Profile settings
              </h2>

              <p>
                Manage your account and appearance.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="cf-profile-close"
            aria-label="Close settings"
            onClick={onClose}
            disabled={busy || Boolean(cropImage)}
          >
            <X size={23} />
          </button>
        </header>

        <form
          className="cf-profile-form"
          onSubmit={handleSave}
        >
          <div className="cf-profile-content">
            {loading ? (
              <div className="cf-profile-loading">
                <LoaderCircle
                  size={30}
                  className="cf-profile-spin"
                />

                <p>Loading your profile...</p>
              </div>
            ) : (
              <>
                {/* PROFILE SUMMARY */}

                <div className="cf-profile-summary">
                  <div className="cf-avatar-wrapper">
                    <Avatar
                      user={{
                        ...user,
                        name,
                        avatar,
                      }}
                      size={86}
                    />

                    <button
                      type="button"
                      className="cf-avatar-camera"
                      aria-label="Change profile picture"
                      title="Change profile picture"
                      disabled={disabled}
                      onClick={() =>
                        fileInputRef.current?.click()
                      }
                    >
                      {avatarBusy ? (
                        <LoaderCircle
                          size={17}
                          className="cf-profile-spin"
                        />
                      ) : (
                        <Camera size={17} />
                      )}
                    </button>
                  </div>

                  <div>
                    <h3>{name || user.name}</h3>

                    <p>@{user.username}</p>

                    {user.isEmailVerified && (
                      <span className="cf-profile-verified">
                        <ShieldCheck size={15} />
                        Verified account
                      </span>
                    )}
                  </div>
                </div>

                {/* PROFILE PICTURE */}

                <div className="cf-profile-section">
                  <h3>
                    <Camera size={18} />
                    Profile picture
                  </h3>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    hidden
                    disabled={disabled}
                    onChange={handleAvatarUpload}
                  />

                  <div className="cf-avatar-actions">
                    <button
                      type="button"
                      className="cf-avatar-upload"
                      disabled={disabled}
                      onClick={() =>
                        fileInputRef.current?.click()
                      }
                    >
                      {avatarBusy ? (
                        <LoaderCircle
                          size={17}
                          className="cf-profile-spin"
                        />
                      ) : (
                        <Upload size={17} />
                      )}

                      {avatarBusy
                        ? "Processing..."
                        : avatar
                          ? "Change picture"
                          : "Upload picture"}
                    </button>

                    {avatar && (
                      <button
                        type="button"
                        className="cf-avatar-remove"
                        disabled={disabled}
                        onClick={handleAvatarRemove}
                      >
                        <Trash2 size={17} />
                        Remove
                      </button>
                    )}
                  </div>

                  <small>
                    JPEG, PNG or WebP. Maximum 2 MB.
                    Images are automatically resized.
                  </small>

                  <small>
                    Picture changes are saved immediately.
                  </small>
                </div>

                {/* PERSONAL INFORMATION */}

                <div className="cf-profile-section">
                  <h3>
                    <UserRound size={18} />
                    Personal information
                  </h3>

                  <label htmlFor="profile-name">
                    Display name
                  </label>

                  <input
                    id="profile-name"
                    value={name}
                    minLength={2}
                    maxLength={50}
                    required
                    disabled={disabled}
                    onChange={(event) =>
                      setName(event.target.value)
                    }
                  />

                  <label htmlFor="profile-username">
                    Username
                  </label>

                  <input
                    id="profile-username"
                    value={`@${user.username}`}
                    readOnly
                  />

                  <small>
                    Your unique connection identifier.
                  </small>

                  <label htmlFor="profile-email">
                    Email address
                  </label>

                  <input
                    id="profile-email"
                    value={user.email || ""}
                    readOnly
                  />

                  <small>
                    Your email is private and is not
                    displayed to other users.
                  </small>

                  <label htmlFor="profile-bio">
                    Bio
                  </label>

                  <textarea
                    id="profile-bio"
                    value={bio}
                    maxLength={160}
                    rows={3}
                    placeholder="Tell your connections about yourself..."
                    disabled={disabled}
                    onChange={(event) =>
                      setBio(event.target.value)
                    }
                  />

                  <span className="cf-profile-count">
                    {bio.length}/160
                  </span>
                </div>

                {/* APPEARANCE */}

                <div className="cf-profile-section">
                  <h3>
                    <Sun size={18} />
                    Appearance
                  </h3>

                  <label>Theme</label>

                  <div className="cf-profile-themes">
                    {THEMES.map(
                      ({ value, label, Icon }) => (
                        <button
                          key={value}
                          type="button"
                          className={
                            theme === value
                              ? "selected"
                              : ""
                          }
                          aria-pressed={theme === value}
                          disabled={disabled}
                          onClick={() => setTheme(value)}
                        >
                          <Icon size={22} />
                          <span>{label}</span>
                        </button>
                      )
                    )}
                  </div>

                  <label>Accent colour</label>

                  <div className="cf-profile-accents">
                    {ACCENTS.map((accent) => (
                      <button
                        key={accent.value}
                        type="button"
                        title={accent.name}
                        aria-label={accent.name}
                        aria-pressed={
                          accentColor === accent.value
                        }
                        disabled={disabled}
                        className={
                          accentColor === accent.value
                            ? "selected"
                            : ""
                        }
                        style={{
                          backgroundColor: accent.value,
                        }}
                        onClick={() =>
                          setAccentColor(accent.value)
                        }
                      >
                        {accentColor === accent.value && (
                          <Check size={20} />
                        )}
                      </button>
                    ))}
                  </div>

                  <div
                    className="cf-profile-preview"
                    style={{
                      "--preview-accent": accentColor,
                    }}
                    data-preview-theme={theme}
                  >
                    <span>Appearance preview</span>

                    <div className="cf-profile-preview-bubble">
                      Hello from ConnectFlow!
                    </div>
                  </div>
                </div>

                {/* NOTIFICATIONS */}

                <div className="cf-profile-section">
                  <h3>
                    <Bell size={18} />
                    Notifications
                  </h3>

                  <label className="cf-profile-notification">
                    <div>
                      <strong>
                        Message notifications
                      </strong>

                      <p>
                        Your preferred notification setting.
                      </p>
                    </div>

                    <input
                      type="checkbox"
                      className="cf-profile-switch"
                      checked={notifications}
                      disabled={disabled}
                      onChange={(event) =>
                        setNotifications(
                          event.target.checked
                        )
                      }
                    />
                  </label>
                </div>
              </>
            )}
          </div>

          {/* FEEDBACK */}

          {(error || success) && (
            <div className="cf-profile-feedback">
              {error && (
                <div
                  className="cf-profile-alert error"
                  role="alert"
                >
                  {error}
                </div>
              )}

              {success && (
                <div
                  className="cf-profile-alert success"
                  role="status"
                >
                  <Check size={18} />
                  {success}
                </div>
              )}
            </div>
          )}

          {/* FOOTER */}

          <footer className="cf-profile-footer">
            <button
              type="button"
              className="cf-profile-cancel"
              disabled={busy || Boolean(cropImage)}
              onClick={onClose}
            >
              Close
            </button>

            <button
              type="submit"
              className="cf-profile-save"
              disabled={
                disabled ||
                name.trim().length < 2
              }
            >
              {saving ? (
                <>
                  <LoaderCircle
                    size={18}
                    className="cf-profile-spin"
                  />
                  Saving...
                </>
              ) : (
                <>
                  <Save size={18} />
                  Save changes
                </>
              )}
            </button>
          </footer>
        </form>
      </section>

      {cropImage && (
        <CropSuspense fallback={<div role="status">Loading photo editor...</div>}><AvatarCropModal
          image={cropImage}
          onClose={closeCropEditor}
          onApply={handleCroppedAvatar}
        /></CropSuspense>
      )}
    </div>
  );
}