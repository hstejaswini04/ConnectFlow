
import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  X,
  UsersRound,
  Copy,
  Check,
  Share2,
  RefreshCw,
  Link2,
  ShieldCheck,
  Clock3,
  Trash2,
  LoaderCircle,
} from "lucide-react";

import {
  generatePersonalInvite,
  getPersonalInvite,
  revokePersonalInvite,
  buildInvitationUrl,
  copyInvitationLink,
} from "../services/invite.service";

import "../styles/invite.css";

const getStorageKey = (userId) =>
  `connectflow:invite:${userId}`;

const getSavedInvite = (userId) => {
  try {
    const raw = localStorage.getItem(
      getStorageKey(userId)
    );

    if (!raw) return null;

    const invite = JSON.parse(raw);

    if (
      !/^[a-f0-9]{64}$/.test(invite.token) ||
      !(new Date(invite.expiresAt).getTime() > Date.now())
    ) {
      return null;
    }

    return invite;
  } catch {
    return null;
  }
};

const saveInvite = (userId, invite) => {
  try {
    localStorage.setItem(
      getStorageKey(userId),
      JSON.stringify(invite)
    );
  } catch {
    // Storage may be unavailable.
  }
};

const removeSavedInvite = (userId) => {
  try {
    localStorage.removeItem(
      getStorageKey(userId)
    );
  } catch {
    // Storage may be unavailable.
  }
};

const getErrorMessage = (error) =>
  error.response?.data?.message ||
  error.message ||
  "Something went wrong. Please try again.";

export default function InviteModal({
  user,
  onClose,
}) {
  const userId = user.id || user._id;

  const [invite, setInvite] = useState(null);
  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const mountedRef = useRef(false);
  const copyTimer = useRef(null);
  const actionRef = useRef(false);
  const closeButtonRef = useRef(null);

  // RESTORE EXISTING INVITATION

  useEffect(() => {
    mountedRef.current = true;

    const controller = new AbortController();

    const initialize = async () => {
      setLoading(true);
      setError("");
      setInvite(null);

      try {
        const status = await getPersonalInvite({
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        setActive(Boolean(status.active));

        const saved = getSavedInvite(userId);

        if (
          status.active &&
          saved &&
          new Date(saved.expiresAt).getTime() ===
            new Date(status.expiresAt).getTime()
        ) {
          setInvite(saved);
        } else {
          removeSavedInvite(userId);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(getErrorMessage(err));
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    initialize();

    return () => {
      mountedRef.current = false;
      controller.abort();
      clearTimeout(copyTimer.current);
    };
  }, [userId]);

  // KEYBOARD ACCESSIBILITY

  useEffect(() => {
    const previousFocus = document.activeElement;

    closeButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (
        event.key === "Escape" &&
        !actionRef.current
      ) {
        onClose();
      }
    };

    document.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      document.removeEventListener(
        "keydown",
        handleKeyDown
      );

      previousFocus?.focus();
    };
  }, [onClose]);

  // GENERATE OR REGENERATE LINK

  const handleGenerate = async () => {
    if (actionRef.current) return;

    if (
      active &&
      !window.confirm(
        "Generate a new invitation? Your previous link will stop working."
      )
    ) {
      return;
    }

    actionRef.current = true;

    setBusy(true);
    setError("");
    setNotice("");
    setCopied(false);

    try {
      const result =
        await generatePersonalInvite();

      const saved = {
        token: result.token,
        expiresAt: result.expiresAt,
      };

      buildInvitationUrl(saved.token);

      saveInvite(userId, saved);

      if (!mountedRef.current) return;

      setInvite(saved);
      setActive(true);

      setNotice(
        "Your invitation link is ready to share."
      );
    } catch (err) {
      if (mountedRef.current) {
        setError(getErrorMessage(err));
      }
    } finally {
      actionRef.current = false;

      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  // COPY LINK

  const handleCopy = async () => {
    if (!invite || busy) return;

    setError("");

    try {
      await copyInvitationLink(invite.token);

      if (!mountedRef.current) return;

      setCopied(true);

      clearTimeout(copyTimer.current);

      copyTimer.current = setTimeout(() => {
        setCopied(false);
      }, 2500);
    } catch (err) {
      if (mountedRef.current) {
        setError(getErrorMessage(err));
      }
    }
  };

  // SHARE LINK

  const handleShare = async () => {
    if (!invite || busy) return;

    setError("");

    try {
      const url = buildInvitationUrl(
        invite.token
      );

      if (navigator.share) {
        await navigator.share({
          title: "Connect with me on ConnectFlow",
          text: "Join me on ConnectFlow!",
          url,
        });
      } else {
        await handleCopy();
      }
    } catch (err) {
      if (
        err.name !== "AbortError" &&
        mountedRef.current
      ) {
        setError(getErrorMessage(err));
      }
    }
  };

  // REVOKE LINK

  const handleRevoke = async () => {
    if (actionRef.current) return;

    const confirmed = window.confirm(
      "Disable this invitation link? Anyone using it will no longer be able to access your invitation."
    );

    if (!confirmed) return;

    actionRef.current = true;

    setBusy(true);
    setError("");
    setNotice("");

    try {
      await revokePersonalInvite();

      removeSavedInvite(userId);

      if (!mountedRef.current) return;

      setInvite(null);
      setActive(false);
      setCopied(false);

      setNotice(
        "Your invitation link has been disabled."
      );
    } catch (err) {
      if (mountedRef.current) {
        setError(getErrorMessage(err));
      }
    } finally {
      actionRef.current = false;

      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  const invitationUrl = invite
    ? buildInvitationUrl(invite.token)
    : "";

  const expiryDate = invite
    ? new Date(invite.expiresAt).toLocaleDateString(
        undefined,
        {
          day: "numeric",
          month: "long",
          year: "numeric",
        }
      )
    : "";

  return (
    <div
      className="cf-invite-overlay"
      onClick={(event) => {
        if (
          event.target === event.currentTarget &&
          !actionRef.current
        ) {
          onClose();
        }
      }}
    >
      <section
        className="cf-invite-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cf-invite-title"
        aria-busy={loading || busy}
      >
        <header className="cf-invite-header">
          <h2 id="cf-invite-title">
            Invite Friends
          </h2>

          <button
            ref={closeButtonRef}
            type="button"
            className="cf-invite-close"
            onClick={onClose}
            disabled={busy}
            aria-label="Close invitation dialog"
          >
            <X size={21} />
          </button>
        </header>

        <div className="cf-invite-hero">
          <div className="cf-invite-hero-icon">
            <UsersRound size={32} />
          </div>

          <h3>
            Good conversations start here.
          </h3>

          <p>
            Share your personal invitation link
            and connect with your friends.
          </p>
        </div>

        {loading ? (
          <div className="cf-invite-loading">
            <LoaderCircle
              size={24}
              className="cf-invite-spinner"
            />

            <span>
              Checking your invitation...
            </span>
          </div>
        ) : (
          <>
            {invite ? (
              <>
                <div className="cf-invite-link-box">
                  <label htmlFor="cf-invite-url">
                    <Link2 size={16} />
                    Your personal invitation link
                  </label>

                  <input
                    id="cf-invite-url"
                    type="text"
                    value={invitationUrl}
                    readOnly
                    onFocus={(event) =>
                      event.target.select()
                    }
                  />
                </div>

                <button
                  type="button"
                  className="cf-invite-primary"
                  onClick={handleCopy}
                  disabled={busy}
                >
                  {copied ? (
                    <Check size={19} />
                  ) : (
                    <Copy size={19} />
                  )}

                  {copied
                    ? "Link copied!"
                    : "Copy invitation link"}
                </button>

                <div className="cf-invite-actions">
                  <button
                    type="button"
                    className="cf-invite-share"
                    onClick={handleShare}
                    disabled={busy}
                  >
                    <Share2 size={17} />
                    Share link
                  </button>

                  <button
                    type="button"
                    className="cf-invite-regenerate"
                    onClick={handleGenerate}
                    disabled={busy}
                  >
                    <RefreshCw size={17} />
                    Regenerate
                  </button>
                </div>

                <div className="cf-invite-expiry">
                  <Clock3 size={15} />

                  <span>
                    Expires on {expiryDate}
                  </span>
                </div>
              </>
            ) : (
              <div className="cf-invite-empty">
                <p>
                  {active
                    ? "An active invitation exists, but its link is unavailable on this device. Generate a replacement to share it."
                    : "Create your personal invitation link to get started."}
                </p>

                <button
                  type="button"
                  className="cf-invite-primary"
                  onClick={handleGenerate}
                  disabled={busy}
                >
                  {busy ? (
                    <LoaderCircle
                      size={19}
                      className="cf-invite-spinner"
                    />
                  ) : (
                    <Link2 size={19} />
                  )}

                  {busy
                    ? "Generating..."
                    : active
                      ? "Generate replacement link"
                      : "Generate invitation link"}
                </button>
              </div>
            )}

            {active && (
              <button
                type="button"
                className="cf-invite-revoke"
                onClick={handleRevoke}
                disabled={busy}
              >
                <Trash2 size={15} />
                Disable invitation link
              </button>
            )}
          </>
        )}

        {error && (
          <div
            className="cf-invite-error"
            role="alert"
          >
            {error}
          </div>
        )}

        {notice && (
          <div
            className="cf-invite-notice"
            role="status"
          >
            <Check size={16} />
            {notice}
          </div>
        )}

        <footer className="cf-invite-security">
          <ShieldCheck size={19} />

          <p>
            You stay in control. People must send
            a connection request and receive your
            approval before starting a private chat.
          </p>
        </footer>
      </section>
    </div>
  );
}
