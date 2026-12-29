import {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";

import {
  registerUser,
  loginUser,
  logoutUser,
  restoreSession,
} from "../services/auth.service";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const initializeAuth = async () => {
      try {
        const data = await restoreSession();

        if (active) {
          setUser(data.user);
        }
      } catch {
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    const handleExpired = () => {
      setUser(null);
    };

    const handleRefreshed = (event) => {
      setUser(event.detail);
    };

    window.addEventListener(
      "auth:expired",
      handleExpired
    );

    window.addEventListener(
      "auth:refreshed",
      handleRefreshed
    );

    initializeAuth();

    return () => {
      active = false;

      window.removeEventListener(
        "auth:expired",
        handleExpired
      );

      window.removeEventListener(
        "auth:refreshed",
        handleRefreshed
      );
    };
  }, []);

  const register = async (credentials) => {
    return registerUser(credentials);
  };

  const login = async (credentials) => {
    const data = await loginUser(credentials);

    setUser(data.user);

    return data;
  };

  const logout = async () => {
    await logoutUser();

    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        register,
        login,
        logout,
        setUser,
      }}
    >
      {children}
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