import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  MessagesSquare,
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  Mail,
  MailCheck,
  LockKeyhole,
  UserRound,
  AtSign,
  ShieldCheck,
  Zap,
  UsersRound,
  LoaderCircle,
  CheckCircle2,
  KeyRound,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

import {
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
} from "../services/auth.service";

import OTPInput from "../components/OTPInput";

import "../styles/auth.css";
import "../styles/verification.css";

const initialForm = {
  name: "",
  username: "",
  email: "",
  identifier: "",
  password: "",
  confirmPassword: "",
};

const screenDetails = {
  login: {
    title: "Welcome back",
    description: "Sign in to continue your conversations.",
  },

  register: {
    title: "Create your account",
    description: "Start connecting with the people who matter.",
  },

  verify: {
    title: "Verify your email",
    description: "Enter the six-digit verification code.",
  },

  forgot: {
    title: "Forgot password?",
    description: "Recover access to your ConnectFlow account.",
  },

  reset: {
    title: "Reset your password",
    description: "Enter your recovery code and a new password.",
  },
};

export default function AuthPage() {
  const navigate = useNavigate();

  const { login, register } = useAuth();

  const [mode, setMode] = useState("login");
  const [form, setForm] = useState(initialForm);

  const [challengeId, setChallengeId] = useState("");
  const [otp, setOtp] = useState("");

  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now());

  const cooldown = Math.max(
    0,
    Math.ceil((resendAt - now) / 1000)
  );

  useEffect(() => {
    const timer = setInterval(
      () => setNow(Date.now()),
      1000
    );

    return () => clearInterval(timer);
  }, []);

  const startCooldown = (seconds = 60) => {
    const current = Date.now();

    setNow(current);
    setResendAt(current + seconds * 1000);
  };

  const updateForm = (field, value) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));

    setError("");
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setChallengeId("");
    setOtp("");
    setError("");
    setSuccess("");
    setShowPassword(false);
    setResendAt(0);

    setForm((previous) => ({
      ...initialForm,
      email: previous.email,
      identifier: previous.email || previous.identifier,
    }));
  };

  const getError = (err) =>
    err.response?.data?.errors?.[0]?.message ||
    err.response?.data?.message ||
    err.message ||
    "Something went wrong. Please try again.";

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (submitting || resending) return;

    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      // SECURE REGISTRATION

      if (mode === "register") {
        const data = await register({
          name: form.name.trim(),
          username: form.username.trim().toLowerCase(),
          email: form.email.trim().toLowerCase(),
          password: form.password,
        });

        if (
          typeof data.challengeId !== "string" ||
          !/^[a-f0-9]{64}$/.test(data.challengeId)
        ) {
          throw new Error(
            "Unable to initialize secure registration. Please try again."
          );
        }

        setChallengeId(data.challengeId);

        setForm({
          ...initialForm,
          email: data.email,
        });

        setMode("verify");
        setOtp("");
        setShowPassword(false);

        if (data.emailSent) {
          startCooldown(
            data.resendAfterSeconds ?? 60
          );

          setSuccess(
            "Verification code sent. Check your inbox."
          );
        } else {
          setResendAt(0);

          setError(
            "Unable to send the verification email. Please request a new code."
          );
        }
      }

      // LOGIN

      else if (mode === "login") {
        await login({
          identifier: form.identifier.trim(),
          password: form.password,
        });

        navigate("/chat", {
          replace: true,
        });
      }

      // CHALLENGE-BASED EMAIL VERIFICATION

      else if (mode === "verify") {
        if (!challengeId) {
          throw new Error(
            "Registration session expired. Please register again."
          );
        }

        if (!/^\d{6}$/.test(otp)) {
          throw new Error(
            "Enter the complete six-digit code."
          );
        }

        await verifyEmail(challengeId, otp);

        switchMode("login");

        setSuccess(
          "Email verified successfully! Your account is ready. You can now sign in."
        );
      }

      // FORGOT PASSWORD

      else if (mode === "forgot") {
        const email =
          form.email.trim().toLowerCase();

        const data = await forgotPassword(email);

        setForm({
          ...initialForm,
          email,
        });

        setChallengeId("");
        setMode("reset");
        setOtp("");
        setShowPassword(false);

        startCooldown(
          data.resendAfterSeconds ?? 60
        );

        setSuccess(data.message);
      }

      // RESET PASSWORD

      else if (mode === "reset") {
        if (!/^\d{6}$/.test(otp)) {
          throw new Error(
            "Enter the complete six-digit code."
          );
        }

        if (
          form.password !== form.confirmPassword
        ) {
          throw new Error(
            "Passwords do not match."
          );
        }

        await resetPassword(
          form.email.trim().toLowerCase(),
          otp,
          form.password
        );

        switchMode("login");

        setSuccess(
          "Password reset successfully. Sign in with your new password."
        );
      }
    } catch (err) {
      if (
        mode === "login" &&
        err.response?.data?.requiresVerification
      ) {
        setForm((previous) => ({
          ...previous,
          password: "",
        }));

        setError(
          "This account has an incomplete registration. It requires secure account recovery."
        );
      } else {
        setError(getError(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  // RESEND OTP

  const handleResend = async () => {
    if (
      cooldown > 0 ||
      resending ||
      submitting
    ) {
      return;
    }

    setResending(true);
    setError("");
    setSuccess("");

    try {
      let data;

      if (mode === "verify") {
        if (!challengeId) {
          throw new Error(
            "Registration session expired. Please register again."
          );
        }

        data = await resendVerification(
          challengeId
        );
      } else if (mode === "reset") {
        data = await forgotPassword(
          form.email.trim().toLowerCase()
        );
      } else {
        return;
      }

      setOtp("");

      startCooldown(
        data.resendAfterSeconds ?? 60
      );

      setSuccess(
        data.message ||
        "A new verification code has been requested."
      );
    } catch (err) {
      setError(getError(err));
    } finally {
      setResending(false);
    }
  };

  const busy = submitting || resending;

  const isOTPMode =
    mode === "verify" || mode === "reset";

  const submitLabels = {
    login: "Sign in",
    register: "Create account",
    verify: "Verify email",
    forgot: "Send reset code",
    reset: "Reset password",
  };

  return (
    <main className="cf-auth-layout">
      <section className="cf-auth-showcase">
        <div className="cf-auth-brand">
          <div className="cf-brand-icon">
            <MessagesSquare size={25} />
          </div>

          <span>
            Connect<span className="cf-accent">Flow</span>
          </span>
        </div>

        <div className="cf-showcase-content">
          <span className="cf-eyebrow">
            CONNECT. COMMUNICATE. COLLABORATE.
          </span>

          <h1>
            Conversations
            <br />
            without
            <br />
            <span className="cf-accent">
              boundaries.
            </span>
          </h1>

          <p>
            A modern space for meaningful conversations.
            Stay connected with friends, teams and
            communities in real time.
          </p>

          <div className="cf-feature-list">
            <div className="cf-feature">
              <div className="cf-feature-icon">
                <Zap size={21} />
              </div>

              <div>
                <strong>Instant messaging</strong>

                <span>
                  Real-time conversations, wherever you are.
                </span>
              </div>
            </div>

            <div className="cf-feature">
              <div className="cf-feature-icon">
                <ShieldCheck size={21} />
              </div>

              <div>
                <strong>Verified accounts</strong>

                <span>
                  Email verification and protected access.
                </span>
              </div>
            </div>

            <div className="cf-feature">
              <div className="cf-feature-icon">
                <UsersRound size={21} />
              </div>

              <div>
                <strong>Better together</strong>

                <span>
                  Private conversations and group chats.
                </span>
              </div>
            </div>
          </div>
        </div>

        <p className="cf-showcase-footer">
          Designed for the way we connect.
        </p>
      </section>

      <section className="cf-auth-panel">
        <div className="cf-auth-form-container">
          <div className="cf-auth-brand cf-mobile-brand">
            <div className="cf-brand-icon">
              <MessagesSquare size={25} />
            </div>

            <span>
              Connect<span className="cf-accent">Flow</span>
            </span>
          </div>

          {mode !== "login" && mode !== "register" && (
            <button
              type="button"
              className="cf-back-button"
              disabled={busy}
              onClick={() => switchMode("login")}
            >
              <ArrowLeft size={16} />
              Back to sign in
            </button>
          )}

          {isOTPMode && (
            <div className="cf-verification-icon">
              {mode === "verify"
                ? <MailCheck size={32} />
                : <KeyRound size={32} />}
            </div>
          )}

          {mode === "forgot" && (
            <div className="cf-verification-icon">
              <LockKeyhole size={32} />
            </div>
          )}

          <h2>{screenDetails[mode].title}</h2>

          <p className="cf-auth-description">
            {screenDetails[mode].description}
          </p>

          {isOTPMode && (
            <div className="cf-email-recipient">
              <Mail size={17} />
              <span>{form.email}</span>
            </div>
          )}

          <form
            className="cf-auth-form"
            onSubmit={handleSubmit}
          >
            {mode === "register" && (
              <>
                <label className="cf-field">
                  <span>Full name</span>

                  <div className="cf-input">
                    <UserRound size={19} />

                    <input
                      value={form.name}
                      placeholder="Enter your full name"
                      autoComplete="name"
                      required
                      minLength={2}
                      maxLength={50}
                      disabled={busy}
                      onChange={(event) =>
                        updateForm(
                          "name",
                          event.target.value
                        )
                      }
                    />
                  </div>
                </label>

                <label className="cf-field">
                  <span>Username</span>

                  <div className="cf-input">
                    <AtSign size={19} />

                    <input
                      value={form.username}
                      placeholder="Choose a username"
                      autoComplete="username"
                      required
                      minLength={3}
                      maxLength={25}
                      pattern="[a-zA-Z0-9_]+"
                      disabled={busy}
                      onChange={(event) =>
                        updateForm(
                          "username",
                          event.target.value
                        )
                      }
                    />
                  </div>

                  <small className="cf-field-hint">
                    Use letters, numbers and underscores.
                  </small>
                </label>
              </>
            )}

            {(mode === "register" ||
              mode === "forgot") && (
              <label className="cf-field">
                <span>Email address</span>

                <div className="cf-input">
                  <Mail size={19} />

                  <input
                    type="email"
                    value={form.email}
                    placeholder="you@example.com"
                    autoComplete="email"
                    required
                    maxLength={254}
                    disabled={busy}
                    onChange={(event) =>
                      updateForm(
                        "email",
                        event.target.value
                      )
                    }
                  />
                </div>

                {mode === "register" && (
                  <small className="cf-field-hint">
                    Your email address is used for
                    authentication and is not shown
                    in other users' profiles.
                  </small>
                )}
              </label>
            )}

            {mode === "login" && (
              <label className="cf-field">
                <span>Email or username</span>

                <div className="cf-input">
                  <Mail size={19} />

                  <input
                    value={form.identifier}
                    placeholder="Enter email or username"
                    autoComplete="username"
                    required
                    disabled={busy}
                    onChange={(event) =>
                      updateForm(
                        "identifier",
                        event.target.value
                      )
                    }
                  />
                </div>
              </label>
            )}

            {isOTPMode && (
              <div className="cf-field">
                <span>Verification code</span>

                <OTPInput
                  value={otp}
                  disabled={busy}
                  onChange={(value) => {
                    setOtp(value);
                    setError("");
                  }}
                />

                <small className="cf-field-hint">
                  Your code is valid for 10 minutes
                  with the default configuration.
                  Check your spam folder if necessary.
                </small>

                {mode === "verify" && (
                  <small className="cf-field-hint">
                    Keep this page open until verification
                    is complete. Never share your code
                    with anyone.
                  </small>
                )}
              </div>
            )}

            {["login", "register", "reset"].includes(mode) && (
              <label className="cf-field">
                <span>
                  {mode === "reset"
                    ? "New password"
                    : "Password"}
                </span>

                <div className="cf-input">
                  <LockKeyhole size={19} />

                  <input
                    type={
                      showPassword ? "text" : "password"
                    }
                    value={form.password}
                    placeholder="Enter your password"
                    autoComplete={
                      mode === "login"
                        ? "current-password"
                        : "new-password"
                    }
                    required
                    minLength={mode === "login" ? 1 : 8}
                    disabled={busy}
                    onChange={(event) =>
                      updateForm(
                        "password",
                        event.target.value
                      )
                    }
                  />

                  <button
                    type="button"
                    className="cf-password-toggle"
                    disabled={busy}
                    aria-label={
                      showPassword
                        ? "Hide password"
                        : "Show password"
                    }
                    onClick={() =>
                      setShowPassword((previous) => !previous)
                    }
                  >
                    {showPassword
                      ? <EyeOff size={18} />
                      : <Eye size={18} />}
                  </button>
                </div>

                {mode !== "login" && (
                  <small className="cf-field-hint">
                    At least 8 characters, including uppercase,
                    lowercase and a number.
                  </small>
                )}
              </label>
            )}

            {mode === "reset" && (
              <label className="cf-field">
                <span>Confirm password</span>

                <div className="cf-input">
                  <LockKeyhole size={19} />

                  <input
                    type={
                      showPassword ? "text" : "password"
                    }
                    value={form.confirmPassword}
                    placeholder="Re-enter your new password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    disabled={busy}
                    onChange={(event) =>
                      updateForm(
                        "confirmPassword",
                        event.target.value
                      )
                    }
                  />
                </div>
              </label>
            )}

            {mode === "login" && (
              <div className="cf-forgot-row">
                <button
                  type="button"
                  className="cf-link-button"
                  disabled={busy}
                  onClick={() => switchMode("forgot")}
                >
                  Forgot password?
                </button>
              </div>
            )}

            {error && (
              <div className="cf-error" role="alert">
                {error}
              </div>
            )}

            {success && (
              <div className="cf-success" role="status">
                <CheckCircle2 size={18} />
                <span>{success}</span>
              </div>
            )}

            <button
              type="submit"
              className="cf-submit"
              disabled={
                busy ||
                (isOTPMode && otp.length !== 6) ||
                (mode === "verify" && !challengeId)
              }
            >
              {submitting ? (
                <>
                  <LoaderCircle
                    size={19}
                    className="spinner"
                  />

                  Please wait...
                </>
              ) : (
                <>
                  {submitLabels[mode]}
                  <ArrowRight size={19} />
                </>
              )}
            </button>
          </form>

          {isOTPMode && (
            <div className="cf-resend-row">
              Didn't receive a code?

              <button
                type="button"
                className="cf-link-button"
                disabled={
                  cooldown > 0 ||
                  busy ||
                  (mode === "verify" && !challengeId)
                }
                onClick={handleResend}
              >
                {resending
                  ? "Sending..."
                  : cooldown > 0
                    ? `Resend in ${cooldown}s`
                    : "Resend code"}
              </button>
            </div>
          )}

          {mode === "verify" && (
            <p className="cf-switch-row">
              Need to start again?

              <button
                type="button"
                className="cf-link-button"
                disabled={busy}
                onClick={() => switchMode("register")}
              >
                Restart registration
              </button>
            </p>
          )}

          {mode === "login" && (
            <p className="cf-switch-row">
              Don't have an account?

              <button
                type="button"
                className="cf-link-button"
                disabled={busy}
                onClick={() => switchMode("register")}
              >
                Create account
              </button>
            </p>
          )}

          {mode === "register" && (
            <p className="cf-switch-row">
              Already have an account?

              <button
                type="button"
                className="cf-link-button"
                disabled={busy}
                onClick={() => switchMode("login")}
              >
                Sign in
              </button>
            </p>
          )}

          <div className="cf-security-footer">
            <ShieldCheck size={15} />
            Secure authentication · ConnectFlow
          </div>
        </div>
      </section>
    </main>
  );
}