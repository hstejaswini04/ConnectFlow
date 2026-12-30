
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  registerUser,
  loginUser,
  logoutUser,
  restoreSession,
} from "../services/auth.service";

import {
  isTemporaryNetworkError,
} from "../api/axios";

const AuthContext = createContext(null);

const MAX_RETRIES = 2;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const [sessionStatus, setSessionStatus] =
    useState("restoring");

  const [sessionError, setSessionError] =
    useState("");

  const [retryKey, setRetryKey] = useState(0);

  const generationRef = useRef(0);
  const retryRef = useRef(null);
  const manualActionRef = useRef(false);

  useEffect(() => {
    let active = true;
    let restoring = false;
    let attempts = 0;

    const clearRetry = () => {
      clearTimeout(retryRef.current);
      retryRef.current = null;
    };

    const initializeAuth = async () => {
      if (
        !active ||
        restoring ||
        manualActionRef.current
      ) {
        return;
      }

      clearRetry();

      restoring = true;

      const generation = generationRef.current;

      const isCurrent = () =>
        active &&
        generation === generationRef.current;

      try {
        const data = await restoreSession();

        if (!isCurrent()) return;

        if (!data?.user) {
          throw new Error(
            "Invalid session response."
          );
        }

        attempts = 0;

        setUser(data.user);
        setSessionStatus("authenticated");
        setSessionError("");
        setLoading(false);
      } catch (error) {
        if (!isCurrent()) return;

        const status = error.response?.status;

        if (status === 401 || status === 403) {
          setUser(null);
          setSessionStatus("unauthenticated");
          setSessionError("");
          setLoading(false);

          return;
        }

        if (
          isTemporaryNetworkError(error) &&
          attempts < MAX_RETRIES
        ) {
          attempts += 1;

          setSessionStatus("reconnecting");

          setSessionError(
            "Reconnecting to ConnectFlow..."
          );

          retryRef.current = setTimeout(
            initializeAuth,
            attempts * 1500
          );

          return;
        }

        setSessionStatus("connection-error");

        setSessionError(
          "Unable to restore your session. Please retry."
        );

        setLoading(false);

        console.warn(
          "Session restoration failed:",
          status || error.code || error.name
        );
      } finally {
        restoring = false;
      }
    };

    const handleExpired = () => {
      generationRef.current += 1;

      clearRetry();

      setUser(null);
      setSessionStatus("unauthenticated");
      setSessionError("");
      setLoading(false);
    };

    const handleRefreshed = (event) => {
      if (
        !event.detail ||
        manualActionRef.current
      ) {
        return;
      }

      clearRetry();

      attempts = 0;

      setUser(event.detail);
      setSessionStatus("authenticated");
      setSessionError("");
      setLoading(false);
    };

    const handleConnectionError = () => {
      if (manualActionRef.current) return;

      setSessionStatus("reconnecting");

      setSessionError(
        "Connection interrupted. Reconnecting..."
      );

      if (
        !restoring &&
        !retryRef.current
      ) {
        attempts = 0;

        retryRef.current = setTimeout(
          initializeAuth,
          1500
        );
      }
    };

    const handleOnline = () => {
      if (
        retryRef.current &&
        !manualActionRef.current
      ) {
        initializeAuth();
      }
    };

    window.addEventListener(
      "auth:expired",
      handleExpired
    );

    window.addEventListener(
      "auth:refreshed",
      handleRefreshed
    );

    window.addEventListener(
      "auth:connection-error",
      handleConnectionError
    );

    window.addEventListener(
      "online",
      handleOnline
    );

    initializeAuth();

    return () => {
      active = false;

      clearRetry();

      window.removeEventListener(
        "auth:expired",
        handleExpired
      );

      window.removeEventListener(
        "auth:refreshed",
        handleRefreshed
      );

      window.removeEventListener(
        "auth:connection-error",
        handleConnectionError
      );

      window.removeEventListener(
        "online",
        handleOnline
      );
    };
  }, [retryKey]);

  const retrySession = () => {
    generationRef.current += 1;

    setSessionStatus("restoring");
    setSessionError("");
    setLoading(true);

    setRetryKey((previous) => previous + 1);
  };

  const register = async (credentials) => {
    return registerUser(credentials);
  };

  const login = async (credentials) => {
    generationRef.current += 1;
    manualActionRef.current = true;

    clearTimeout(retryRef.current);
    retryRef.current = null;

    try {
      const data = await loginUser(credentials);

      setUser(data.user);
      setSessionStatus("authenticated");
      setSessionError("");
      setLoading(false);

      return data;
    } finally {
      manualActionRef.current = false;
    }
  };

  const logout = async () => {
    generationRef.current += 1;
    manualActionRef.current = true;

    clearTimeout(retryRef.current);
    retryRef.current = null;

    try {
      await logoutUser();

      setUser(null);
      setSessionStatus("unauthenticated");
      setSessionError("");
      setLoading(false);
    } finally {
      manualActionRef.current = false;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        sessionStatus,
        sessionError,
        retrySession,
        register,
        login,
        logout,
        setUser,
      }}
    >
      {!user &&
      sessionStatus === "connection-error" ? (
        <main
          style={{
            minHeight: "100dvh",
            display: "grid",
            placeItems: "center",
            background: "#111827",
            color: "#e5e7eb",
            padding: "24px",
          }}
        >
          <section
            role="alert"
            style={{
              width: "100%",
              maxWidth: "380px",
              textAlign: "center",
              padding: "32px",
              borderRadius: "20px",
              background: "#1f2937",
              border: "1px solid #374151",
            }}
          >
            <h2>ConnectFlow</h2>

            <p
              style={{
                margin: "16px 0",
                color: "#cbd5e1",
                lineHeight: 1.6,
              }}
            >
              {sessionError}
            </p>

            <button
              type="button"
              onClick={retrySession}
              style={{
                border: 0,
                borderRadius: "12px",
                padding: "12px 24px",
                background: "#5eead4",
                color: "#134e4a",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Retry connection
            </button>
          </section>
        </main>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used within AuthProvider"
    );
  }

  return context;
}
