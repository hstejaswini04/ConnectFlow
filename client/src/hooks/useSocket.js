import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

import {
  getAccessToken,
  refreshAccessToken,
} from "../api/axios";

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  "http://localhost:5000";

export default function useSocket(userId) {
  const socketRef = useRef(null);

  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!userId) return;

    let active = true;
    let recovering = false;

    const connection = io(SOCKET_URL, {
      autoConnect: false,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,

      auth: (callback) => {
        callback({
          token: getAccessToken(),
        });
      },
    });

    socketRef.current = connection;
    setSocket(connection);

    const recoverSession = async () => {
      if (!active || recovering) return;

      recovering = true;

      try {
        await refreshAccessToken();

        if (active && !connection.connected) {
          connection.connect();
        }
      } catch {
        // Authentication context handles expired sessions.
      } finally {
        recovering = false;
      }
    };

    connection.on("socket:ready", () => {
      if (active) setConnected(true);
    });

    connection.on("disconnect", (reason) => {
      if (!active) return;

      setConnected(false);

      if (reason === "io server disconnect") {
        recoverSession();
      }
    });

    connection.on("connect_error", (error) => {
      if (!active) return;

      setConnected(false);

      if (error.message === "Unauthorized") {
        recoverSession();
      }
    });

    connection.connect();

    return () => {
      active = false;

      connection.removeAllListeners();
      connection.disconnect();

      socketRef.current = null;

      setSocket(null);
      setConnected(false);
    };
  }, [userId]);

  return {
    socket,
    connected,
    socketRef,
  };
}