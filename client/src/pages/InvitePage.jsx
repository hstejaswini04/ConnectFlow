
import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  useParams,
  useNavigate,
} from "react-router-dom";

import {
  MessagesSquare,
  UserRoundPlus,
  ShieldCheck,
  LoaderCircle,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

import {
  previewInvitation,
  previewPublicInvitation,
} from "../services/invite.service";

import {
  sendConnectionRequest,
} from "../services/connection.service";

import {
  savePendingInvite,
  clearPendingInvite,
} from "../utils/inviteRedirect";

import "../styles/invite-page.css";

const getErrorMessage = (error) =>
  error.response?.data?.message ||
  error.message ||
  "Something went wrong. Please try again.";

export default function InvitePage() {
  const { token } = useParams();
  const navigate = useNavigate();

  const {
    user,
    loading: authLoading,
    isAuthenticated,
  } = useAuth();

  const [invite, setInvite] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  const sendingRef = useRef(false);
  const requestVersion = useRef(0);

  const validToken =
    typeof token === "string" &&
    /^[a-f0-9]{64}$/.test(token);

  const userId = user?.id || user?._id;

  // LOAD PERSONALIZED INVITATION

  useEffect(() => {
    const version = ++requestVersion.current;

    setInvite(null);
    setError("");
    setActionError("");
    setSent(false);
    setSending(false);

    sendingRef.current = false;

    if (!validToken) {
      setError("This invitation link is invalid.");
      setLoading(false);
      return;
    }

    if (authLoading) {
      setLoading(true);
      return;
    }

    const controller = new AbortController();

    const loadInvitation = async () => {
      setLoading(true);

      try {
        const result = isAuthenticated
          ? await previewInvitation(token, {
              signal: controller.signal,
            })
          : await previewPublicInvitation(token, {
              signal: controller.signal,
            });

        if (
          controller.signal.aborted ||
          version !== requestVersion.current
        ) {
          return;
        }

        if (
          !result?.owner?.name ||
          !result?.owner?.username ||
          (isAuthenticated && !result.owner.id)
        ) {
          throw new Error(
            "Invalid invitation response."
          );
        }

        setInvite(result);

        if (isAuthenticated) {
          clearPendingInvite();
        }
      } catch (err) {
        if (
          controller.signal.aborted ||
          version !== requestVersion.current
        ) {
          return;
        }

        setError(getErrorMessage(err));

        if (
          isAuthenticated &&
          [400, 404].includes(
            err.response?.status
          )
        ) {
          clearPendingInvite();
        }
      } finally {
        if (
          !controller.signal.aborted &&
          version === requestVersion.current
        ) {
          setLoading(false);
        }
      }
    };

    loadInvitation();

    return () => {
      controller.abort();
      requestVersion.current += 1;
    };
  }, [
    token,
    validToken,
    authLoading,
    isAuthenticated,
    userId,
    retryKey,
  ]);

  // SIGN IN OR REGISTER

  const handleSignIn = () => {
    if (!validToken || !invite?.owner) {
      return;
    }

    if (!savePendingInvite(token)) {
      setActionError(
        "Browser storage is unavailable. Please sign in and reopen the invitation link."
      );

      return;
    }

    navigate("/login", { replace: true });
  };

  // SEND CONNECTION REQUEST

  const handleSendRequest = async () => {
    if (
      !invite?.owner?.id ||
      !isAuthenticated ||
      sendingRef.current ||
      sent
    ) {
      return;
    }

    sendingRef.current = true;

    const version = requestVersion.current;

    setSending(true);
    setActionError("");

    try {
      // Confirm invitation is still valid.

      const latestInvite =
        await previewInvitation(token);

      if (
        version !== requestVersion.current
      ) {
        return;
      }

      if (
        latestInvite?.owner?.id !==
        invite.owner.id
      ) {
        throw new Error(
          "This invitation is no longer available."
        );
      }

      // Use existing connection service.

      const result =
        await sendConnectionRequest(
          latestInvite.owner.id
        );

      if (
        version !== requestVersion.current
      ) {
        return;
      }

      if (result?.success === false) {
        throw new Error(
          result.message ||
          "Unable to send connection request."
        );
      }

      setSent(true);
      clearPendingInvite();
    } catch (err) {
      if (
        version === requestVersion.current
      ) {
        setActionError(
          getErrorMessage(err)
        );
      }
    } finally {
      if (
        version === requestVersion.current
      ) {
        sendingRef.current = false;
        setSending(false);
      }
    }
  };

  // RETURN TO CONNECTFLOW

  const handleBack = () => {
    clearPendingInvite();

    navigate(
      isAuthenticated ? "/chat" : "/login",
      { replace: true }
    );
  };

  // INVITER PROFILE DETAILS

  const ownerName =
    invite?.owner?.name || "";

  const ownerUsername =
    invite?.owner?.username || "";

  const initials =
    ownerName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) =>
        word[0].toUpperCase()
      )
      .join("") || "?";

  return (
    <main className="cf-invite-page">
      <section className="cf-invite-page-card">

        {/* CONNECTFLOW BRAND */}

        <div className="cf-invite-page-brand">
          <MessagesSquare size={28} />

          <span>
            Connect<span>Flow</span>
          </span>
        </div>

        {/* LOADING STATE */}

        {authLoading || loading ? (
          <div className="cf-invite-page-loading">
            <LoaderCircle
              size={32}
              className="cf-invite-spinner"
            />

            <h2>Opening invitation...</h2>

            <p>Please wait a moment.</p>
          </div>

        /* ERROR STATE */

        ) : error ? (
          <div className="cf-invite-page-error">
            <AlertCircle size={36} />

            <h2>
              Unable to open invitation
            </h2>

            <p role="alert">{error}</p>

            {validToken && (
              <button
                type="button"
                className="cf-invite-page-primary"
                onClick={() =>
                  setRetryKey(
                    (value) => value + 1
                  )
                }
              >
                Try again
              </button>
            )}
          </div>

        /* PUBLIC INVITATION PREVIEW */

        ) : !isAuthenticated && invite ? (
          <>
            <div className="cf-invite-page-avatar">
              {initials}
            </div>

            <h1>You're invited!</h1>

            <p>
              <strong>
                {ownerName}
              </strong>{" "}
              wants to connect with you
              on ConnectFlow.
            </p>

            <span className="cf-invite-page-username">
              @{ownerUsername}
            </span>

            <p>
              Sign in or create an account
              to connect with {ownerName}.
            </p>

            <button
              type="button"
              className="cf-invite-page-primary"
              onClick={handleSignIn}
            >
              Sign in or create account
            </button>

            {actionError && (
              <div
                className="cf-invite-page-error"
                role="alert"
              >
                <AlertCircle size={20} />

                <p>{actionError}</p>
              </div>
            )}
          </>

        /* AUTHENTICATED INVITATION */

        ) : isAuthenticated && invite ? (
          <>
            <div className="cf-invite-page-avatar">
              {initials}
            </div>

            <h1>{ownerName}</h1>

            <span className="cf-invite-page-username">
              @{ownerUsername}
            </span>

            {sent ? (
              <>
                <div
                  className="cf-invite-page-security"
                  role="status"
                >
                  <CheckCircle2 size={22} />

                  <span>
                    Connection request sent successfully!
                  </span>
                </div>

                <p>
                  You can start chatting with{" "}
                  {ownerName} once your connection
                  request is accepted.
                </p>

                <button
                  type="button"
                  className="cf-invite-page-primary"
                  onClick={handleBack}
                >
                  Go to conversations
                </button>
              </>
            ) : (
              <>
                <p>
                  {ownerName} has invited you
                  to connect on ConnectFlow.
                </p>

                <button
                  type="button"
                  className="cf-invite-page-primary"
                  onClick={handleSendRequest}
                  disabled={sending}
                >
                  {sending ? (
                    <LoaderCircle
                      size={19}
                      className="cf-invite-spinner"
                    />
                  ) : (
                    <UserRoundPlus size={19} />
                  )}

                  {sending
                    ? "Sending request..."
                    : "Send connection request"}
                </button>

                {actionError && (
                  <div
                    className="cf-invite-page-error"
                    role="alert"
                  >
                    <AlertCircle size={20} />

                    <p>{actionError}</p>
                  </div>
                )}
              </>
            )}
          </>
        ) : null}

        {/* BACK BUTTON */}

        {!sent && (
          <button
            type="button"
            className="cf-invite-page-back"
            onClick={handleBack}
            disabled={sending}
          >
            <ArrowLeft size={16} />

            {isAuthenticated
              ? "Back to conversations"
              : "Back to ConnectFlow"}
          </button>
        )}

        {/* SECURITY FOOTER */}

        <div className="cf-invite-page-security">
          <ShieldCheck size={19} />

          <span>
            Private connections.
            Your approval always matters.
          </span>
        </div>
      </section>
    </main>
  );
}
