import { lazy, Suspense } from "react";


import {
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import { LoaderCircle } from "lucide-react";

import { useAuth } from "./context/AuthContext";

const AuthPage = lazy(() => import("./pages/AuthPage"));
const ChatPage = lazy(() => import("./pages/ChatPage"));
const InvitePage = lazy(() => import("./pages/InvitePage"));

import {
  getPostLoginPath,
} from "./utils/inviteRedirect";

// AUTHENTICATED REDIRECTION

function AuthenticatedRedirect() {
  return (
    <Navigate
      to={getPostLoginPath()}
      replace
    />
  );
}

// PROTECTED CHAT PAGE

function ProtectedChat() {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
      />
    );
  }

  const destination = getPostLoginPath();

  if (destination !== "/chat") {
    return (
      <Navigate
        to={destination}
        replace
      />
    );
  }

  return <ChatPage />;
}

// MAIN APPLICATION ROUTER

export default function App() {
  const {
    loading,
    isAuthenticated,
  } = useAuth();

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
    <Suspense
      fallback={
        <div
          role="status"
          style={{
            minHeight: "100dvh",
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
      }
    >
      <Routes>
      {/* HOME ROUTE */}

      <Route
        path="/"
        element={
          isAuthenticated
            ? <AuthenticatedRedirect />
            : <Navigate to="/login" replace />
        }
      />

      {/* AUTHENTICATION ROUTE */}

      <Route
        path="/login"
        element={
          isAuthenticated
            ? <AuthenticatedRedirect />
            : <AuthPage />
        }
      />

      {/* PROTECTED CHAT DASHBOARD */}

      <Route
        path="/chat"
        element={<ProtectedChat />}
      />

      {/* PERSONAL INVITATION ROUTE */}

      <Route
        path="/invite/:token"
        element={<InvitePage />}
      />

      {/* FALLBACK ROUTE */}

      <Route
        path="*"
        element={
          <Navigate
            to="/"
            replace
          />
        }
      />
      </Routes>
    </Suspense>
  );
}
