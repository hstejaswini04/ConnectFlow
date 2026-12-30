import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

import {
  getAccessToken,
  refreshAccessToken,
} from "../api/axios";

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  "http://localhost:5000";

const MAX_RECOVERY_DELAY = 30000;

export default function useSocket(userId) {
  const socketRef = useRef(null);

  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!userId) return;

    let active = true;
    let recovering = false;
    let sessionExpired = false;
    let recoveryTimer = null;
    let recoveryAttempts = 0;

    const connection = io(SOCKET_URL, {
      autoConnect: false,

      transports: ["websocket", "polling"],
      tryAllTransports: true,

      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      randomizationFactor: 0.5,

      timeout: 20000,

      auth: (callback) => {
        callback({
          token: getAccessToken(),
        });
      },
    });

    socketRef.current = connection;
    setSocket(connection);

    // CLEAR SCHEDULED RECOVERY

    const clearRecoveryTimer = () => {
      if (recoveryTimer !== null) {
        window.clearTimeout(recoveryTimer);
        recoveryTimer = null;
      }
    };

    // SCHEDULE SESSION RECOVERY

    const scheduleRecovery = () => {
      if (
        !active ||
        sessionExpired ||
        recoveryTimer !== null ||
        connection.connected
      ) {
        return;
      }

      const delay = Math.min(
        1000 * 2 ** Math.min(recoveryAttempts, 5),
        MAX_RECOVERY_DELAY
      );

      recoveryAttempts += 1;

      recoveryTimer = window.setTimeout(() => {
        recoveryTimer = null;
        recoverSession();
      }, delay);
    };

    // RECOVER AUTHENTICATED SESSION

    const recoverSession = async () => {
      if (
        !active ||
        recovering ||
        sessionExpired ||
        connection.connected
      ) {
        return;
      }

      if (!navigator.onLine) {
        return;
      }

      clearRecoveryTimer();
      recovering = true;

      try {
        await refreshAccessToken();

        if (
          active &&
          !sessionExpired &&
          !connection.connected
        ) {
          connection.connect();
        }
      } catch (error) {
        if (!active) return;

        const status = error.response?.status;

        if (status === 401 || status === 403) {
          sessionExpired = true;
          clearRecoveryTimer();
          connection.disconnect();
          return;
        }

        if (error.code === "ERR_CANCELED") {
          return;
        }

        // Retry temporary failures with backoff.

        scheduleRecovery();
      } finally {
        recovering = false;
      }
    };

    // SERVER AUTHENTICATION COMPLETED

    const handleReady = () => {
      if (!active || sessionExpired) return;

      clearRecoveryTimer();
      recoveryAttempts = 0;

      setConnected(true);
    };

    // CONNECTION LOST

    const handleDisconnect = (reason) => {
      if (!active) return;

      setConnected(false);

      if (sessionExpired) return;

      if (reason === "io server disconnect") {
        scheduleRecovery();
      }
    };

    // CONNECTION ERROR

    const handleConnectError = (error) => {
      if (!active) return;

      setConnected(false);

      if (sessionExpired) return;

      const message = String(
        error?.message || ""
      ).toLowerCase();

      const authenticationError =
        message.includes("unauthorized") ||
        message.includes("jwt expired") ||
        message.includes("invalid token") ||
        message.includes("session expired");

      if (authenticationError) {
        scheduleRecovery();
        return;
      }

      // Socket.IO handles transport failures.
      // Recover manually if automatic
      // reconnection is no longer active.

      if (!connection.active) {
        scheduleRecovery();
      }
    };

    // INTERNET CONNECTION RESTORED

    const handleOnline = () => {
      if (
        !active ||
        sessionExpired ||
        connection.connected
      ) {
        return;
      }

      clearRecoveryTimer();

      if (!connection.active) {
        recoverSession();
      }
    };

    // INTERNET CONNECTION LOST

    const handleOffline = () => {
      if (!active) return;

      clearRecoveryTimer();
      setConnected(false);
    };

    // AUTHENTICATION SESSION EXPIRED

    const handleSessionExpired = () => {
      if (!active) return;

      sessionExpired = true;

      clearRecoveryTimer();
      connection.disconnect();

      setConnected(false);
    };

    // REGISTER SOCKET LISTENERS

    connection.on(
      "socket:ready",
      handleReady
    );

    connection.on(
      "disconnect",
      handleDisconnect
    );

    connection.on(
      "connect_error",
      handleConnectError
    );

    // REGISTER BROWSER LISTENERS

    window.addEventListener(
      "online",
      handleOnline
    );

    window.addEventListener(
      "offline",
      handleOffline
    );

    window.addEventListener(
      "auth:expired",
      handleSessionExpired
    );

    // START CONNECTION

    connection.connect();

    // CLEANUP

    return () => {
      active = false;

      clearRecoveryTimer();

      window.removeEventListener(
        "online",
        handleOnline
      );

      window.removeEventListener(
        "offline",
        handleOffline
      );

      window.removeEventListener(
        "auth:expired",
        handleSessionExpired
      );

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