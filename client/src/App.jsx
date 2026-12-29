import {
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import { LoaderCircle } from "lucide-react";

import { useAuth } from "./context/AuthContext";
import AuthPage from "./pages/AuthPage";
import ChatPage from "./pages/ChatPage";

export default function App() {
  const { loading, isAuthenticated } = useAuth();

  if (loading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
        }}
      >
        <LoaderCircle
          size={36}
          color="#38bfa9"
          className="spinner"
          aria-label="Loading ConnectFlow"
        />
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/"
        element={
          <Navigate
            to={isAuthenticated ? "/chat" : "/login"}
            replace
          />
        }
      />

      <Route
        path="/login"
        element={
          isAuthenticated
            ? <Navigate to="/chat" replace />
            : <AuthPage />
        }
      />

      <Route
        path="/chat"
        element={
          isAuthenticated
            ? <ChatPage />
            : <Navigate to="/login" replace />
        }
      />

      <Route
        path="*"
        element={<Navigate to="/" replace />}
      />
    </Routes>
  );
}