import { useEffect, useRef, useState } from "react";

const MAX_DURATION = 300;

export default function useVoiceRecorder() {
  const [status, setStatus] = useState("idle");
  const [duration, setDuration] = useState(0);
  const [recording, setRecording] = useState(null);
  const [error, setError] = useState("");

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const chunksRef = useRef([]);
  const urlRef = useRef(null);
  const generationRef = useRef(0);
  const startedAtRef = useRef(0);
  const busyRef = useRef(false);

  const releaseResources = () => {
    clearInterval(timerRef.current);
    timerRef.current = null;

    streamRef.current?.getTracks().forEach(
      (track) => track.stop()
    );

    streamRef.current = null;
  };

  const revokePreview = () => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
  };

  const stopRecording = () => {
    const recorder = recorderRef.current;

    if (recorder?.state === "recording") {
      recorder.stop();
    }

    clearInterval(timerRef.current);
  };

  const cancelRecording = () => {
    generationRef.current += 1;

    const recorder = recorderRef.current;

    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = null;
      recorder.stop();
    }

    recorderRef.current = null;

    releaseResources();
    revokePreview();

    chunksRef.current = [];
    busyRef.current = false;

    setRecording(null);
    setDuration(0);
    setError("");
    setStatus("idle");
  };

  const startRecording = async () => {
    if (busyRef.current) return;

    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError("Voice recording is unavailable in this browser.");
      return;
    }

    busyRef.current = true;

    const generation = ++generationRef.current;

    revokePreview();

    setRecording(null);
    setDuration(0);
    setError("");
    setStatus("requesting");

    try {
      const stream =
        await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });

      if (generation !== generationRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;

      const supportedType = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((type) =>
        MediaRecorder.isTypeSupported(type)
      );

      const recorder = supportedType
        ? new MediaRecorder(stream, {
            mimeType: supportedType,
          })
        : new MediaRecorder(stream);

      recorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (
          generation === generationRef.current &&
          event.data.size > 0
        ) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        if (generation !== generationRef.current) return;

        releaseResources();
        busyRef.current = false;

        const mimeType =
          recorder.mimeType ||
          chunksRef.current[0]?.type ||
          "audio/webm";

        const blob = new Blob(chunksRef.current, {
          type: mimeType,
        });

        chunksRef.current = [];

        if (!blob.size || blob.size > 10 * 1024 * 1024) {
          setStatus("idle");
          setError("Recording is empty or exceeds 10 MB.");
          return;
        }

        const extension = mimeType.includes("mp4")
          ? "m4a"
          : mimeType.includes("ogg")
          ? "ogg"
          : "webm";

        const file = new File(
          [blob],
          `voice-${Date.now()}.${extension}`,
          { type: mimeType }
        );

        const previewUrl = URL.createObjectURL(file);

        urlRef.current = previewUrl;

        const seconds = Math.min(
          MAX_DURATION,
          Math.max(
            1,
            Math.round(
              (Date.now() - startedAtRef.current) / 1000
            )
          )
        );

        setDuration(seconds);

        setRecording({
          file,
          category: "voice",
          previewUrl,
          duration: seconds,
        });

        setStatus("ready");
      };

      recorder.onerror = () => {
        if (generation !== generationRef.current) return;

        cancelRecording();
        setError("Unable to record audio.");
      };

      recorder.start(250);

      startedAtRef.current = Date.now();

      setStatus("recording");

      timerRef.current = setInterval(() => {
        const elapsed = Math.floor(
          (Date.now() - startedAtRef.current) / 1000
        );

        setDuration(Math.min(elapsed, MAX_DURATION));

        if (elapsed >= MAX_DURATION) {
          stopRecording();
        }
      }, 250);
    } catch (err) {
      if (generation !== generationRef.current) return;

      releaseResources();
      busyRef.current = false;

      setStatus("idle");

      setError(
        err.name === "NotAllowedError"
          ? "Please allow microphone access."
          : "Unable to access your microphone."
      );
    }
  };

  useEffect(() => {
    return () => {
      generationRef.current += 1;

      const recorder = recorderRef.current;

      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = null;
        recorder.stop();
      }

      releaseResources();
      revokePreview();
    };
  }, []);

  return {
    status,
    duration,
    recording,
    error,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}