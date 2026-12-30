import {
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";

import {
  getMessagePins,
  updateMessagePin,
  getPinError,
} from "../services/messagePin.service";

export default function useMessagePins(
  conversationId,
  socket
) {
  const [pins, setPins] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const versionRef = useRef(0);
  const controllerRef = useRef(null);
  const busyRef = useRef(false);
  const generationRef = useRef(0);

  const refreshPins = useCallback(async () => {
    if (!conversationId) return;

    controllerRef.current?.abort();

    const controller = new AbortController();
    controllerRef.current = controller;

    const version = ++versionRef.current;

    setLoading(true);

    try {
      const result = await getMessagePins(
        conversationId,
        { signal: controller.signal }
      );

      if (
        !controller.signal.aborted &&
        version === versionRef.current
      ) {
        setPins(result);
        setError("");
      }
    } catch (err) {
      if (
        !controller.signal.aborted &&
        version === versionRef.current
      ) {
        setError(getPinError(err));
      }
    } finally {
      if (version === versionRef.current) {
        setLoading(false);
      }
    }
  }, [conversationId]);

  useEffect(() => {
    generationRef.current++;
    busyRef.current = false;

    setPins([]);
    setBusy(false);
    setLoading(false);
    setError("");

    void refreshPins();

    return () => {
      generationRef.current++;
      versionRef.current++;
      controllerRef.current?.abort();
    };
  }, [conversationId, refreshPins]);

  useEffect(() => {
    if (!socket || !conversationId) return;

    const handleChange = (payload) => {
      const id = payload?.conversationId;

      if (String(id) === String(conversationId)) {
        void refreshPins();
      }
    };

    const events = [
      "message:pins-updated",
      "message:updated",
      "message:hidden",
      "conversation:cleared",
      "conversation:deleted",
    ];

    events.forEach((event) => {
      socket.on(event, handleChange);
    });

    socket.on("connect", refreshPins);

    return () => {
      events.forEach((event) => {
        socket.off(event, handleChange);
      });

      socket.off("connect", refreshPins);
    };
  }, [socket, conversationId, refreshPins]);

  const togglePin = useCallback(
    async (messageId, pinned) => {
      if (!conversationId || busyRef.current) {
        return false;
      }

      const generation = generationRef.current;

      busyRef.current = true;
      setBusy(true);
      setError("");

      try {
        await updateMessagePin(
          conversationId,
          messageId,
          pinned
        );

        if (generation !== generationRef.current) {
          return false;
        }

        await refreshPins();

        return true;
      } catch (err) {
        if (generation === generationRef.current) {
          setError(getPinError(err));
        }

        return false;
      } finally {
        if (generation === generationRef.current) {
          busyRef.current = false;
          setBusy(false);
        }
      }
    },
    [conversationId, refreshPins]
  );

  const isPinned = useCallback(
    (messageId) =>
      pins.some(
        (pin) =>
          String(pin.messageId) === String(messageId)
      ),
    [pins]
  );

  return {
    pins,
    loading,
    busy,
    error,
    isPinned,
    togglePin,
    refreshPins,
    clearError: () => setError(""),
  };
}