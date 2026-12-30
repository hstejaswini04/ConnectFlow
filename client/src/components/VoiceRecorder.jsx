import {
  Mic,
  Square,
  Trash2,
  Check,
  LoaderCircle,
} from "lucide-react";

import "../styles/voice-recorder.css";

const formatDuration = (seconds) => {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;

  return `${minutes}:${String(remaining).padStart(2, "0")}`;
};

export default function VoiceRecorder({
  recorder,
  disabled = false,
  onAttach,
}) {
  const {
    status,
    duration,
    recording,
    error,
    startRecording,
    stopRecording,
    cancelRecording,
  } = recorder;

  const attachRecording = () => {
    if (!recording || disabled) return;

    onAttach(recording);
  };

  return (
    <div className="cf-voice-recorder">
      {status === "idle" && (
        <button
          type="button"
          className="cf-mic-button"
          title="Record voice message"
          aria-label="Record voice message"
          disabled={disabled}
          onClick={startRecording}
        >
          <Mic size={22} />
        </button>
      )}

      {status !== "idle" && (
        <div className="cf-voice-panel">
          <button
            type="button"
            className="cf-voice-cancel"
            title="Discard recording"
            aria-label="Discard recording"
            onClick={cancelRecording}
          >
            <Trash2 size={20} />
          </button>

          {status === "requesting" && (
            <div className="cf-voice-status">
              <LoaderCircle
                size={19}
                className="cf-voice-spinner"
              />

              <span>Waiting for microphone...</span>
            </div>
          )}

          {status === "recording" && (
            <>
              <div className="cf-voice-status">
                <span className="cf-recording-dot" />

                <span className="cf-voice-time">
                  {formatDuration(duration)}
                </span>

                <span>Recording...</span>
              </div>

              <button
                type="button"
                className="cf-voice-stop"
                title="Stop recording"
                aria-label="Stop recording"
                onClick={stopRecording}
              >
                <Square size={17} fill="currentColor" />
              </button>
            </>
          )}

          {status === "ready" && recording && (
            <>
              <div className="cf-voice-preview">
                <audio
                  src={recording.previewUrl}
                  controls
                  preload="metadata"
                  aria-label="Preview voice recording"
                />

                <span className="cf-voice-time">
                  {formatDuration(duration)}
                </span>
              </div>

              <button
                type="button"
                className="cf-voice-confirm"
                title="Attach voice message"
                aria-label="Attach voice message"
                disabled={disabled}
                onClick={attachRecording}
              >
                <Check size={22} />
              </button>
            </>
          )}
        </div>
      )}

      {error && (
        <div className="cf-voice-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}