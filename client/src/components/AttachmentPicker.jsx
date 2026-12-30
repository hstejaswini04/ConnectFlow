
import { useRef, useState } from "react";

import {
  Paperclip,
  FileText,
  Image,
  Film,
  Music,
  Mic,
  X,
  RotateCw,
  CheckCircle2,
  LoaderCircle,
} from "lucide-react";

import {
  ACCEPTED_FILE_TYPES,
  MAX_ATTACHMENTS,
  validateAttachment,
  formatFileSize,
} from "../services/attachment.service";

import "../styles/attachments.css";

const CATEGORY_ICONS = {
  image: Image,
  video: Film,
  document: FileText,
  audio: Music,
  voice: Mic,
};

export default function AttachmentPicker({
  attachments = [],
  disabled = false,
  onAdd,
  onRemove,
  onRetry,
}) {
  const inputRef = useRef(null);

  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");

  const remaining =
    MAX_ATTACHMENTS - attachments.length;

  const handleFiles = (fileList) => {
    if (disabled) return;

    setError("");

    const files = Array.from(fileList || []);

    if (!files.length) return;

    if (files.length > remaining) {
      setError(
        `You can attach up to ${MAX_ATTACHMENTS} files per message.`
      );

      return;
    }

    const accepted = [];
    const errors = [];

    for (const file of files) {
      try {
        accepted.push(
          validateAttachment(file)
        );
      } catch (err) {
        errors.push(
          `${file.name}: ${err.message}`
        );
      }
    }

    if (errors.length) {
      setError(errors.join(" "));
    }

    if (accepted.length) {
      onAdd?.(accepted);
    }
  };

  const handleInputChange = (event) => {
    handleFiles(event.target.files);

    event.target.value = "";
  };

  const handleDragOver = (event) => {
    event.preventDefault();

    if (!disabled && remaining > 0) {
      setDragging(true);
    }
  };

  const handleDragLeave = (event) => {
    if (
      !event.currentTarget.contains(
        event.relatedTarget
      )
    ) {
      setDragging(false);
    }
  };

  const handleDrop = (event) => {
    event.preventDefault();

    setDragging(false);

    handleFiles(event.dataTransfer.files);
  };

  return (
    <div
      className={`cf-attachment-picker ${
        dragging ? "is-dragging" : ""
      }`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_FILE_TYPES}
        multiple
        hidden
        disabled={disabled || remaining <= 0}
        onChange={handleInputChange}
      />

      {attachments.length > 0 && (
        <div className="cf-attachment-list">
          {attachments.map((item) => {
            const Icon =
              CATEGORY_ICONS[item.category] ||
              FileText;

            const progress = Math.max(
              0,
              Math.min(
                100,
                Number(item.progress) || 0
              )
            );

            return (
              <div
                className={`cf-attachment-card ${
                  item.status === "error"
                    ? "has-error"
                    : ""
                }`}
                key={item.localId}
              >
                <div className="cf-attachment-preview">
                  {item.category === "image" &&
                  item.previewUrl ? (
                    <img
                      src={item.previewUrl}
                      alt={item.name}
                      draggable={false}
                    />
                  ) : (
                    <Icon size={23} />
                  )}
                </div>

                <div className="cf-attachment-details">
                  <span
                    className="cf-attachment-name"
                    title={item.name}
                  >
                    {item.name}
                  </span>

                  <span className="cf-attachment-size">
                    {formatFileSize(item.size)}
                  </span>

                  {item.status === "uploading" && (
                    <>
                      <div
                        className="cf-upload-progress"
                        role="progressbar"
                        aria-label="Upload progress"
                        aria-valuenow={progress}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          style={{
                            width: `${progress}%`,
                          }}
                        />
                      </div>

                      <span className="cf-upload-status">
                        {progress === 100
                          ? "Processing..."
                          : `Uploading ${progress}%`}
                      </span>
                    </>
                  )}

                  {item.status === "ready" && (
                    <span className="cf-upload-ready">
                      <CheckCircle2 size={12} />
                      Ready to send
                    </span>
                  )}

                  {item.status === "queued" && (
                    <span className="cf-upload-status">
                      Waiting to upload
                    </span>
                  )}

                  {item.status === "error" && (
                    <span className="cf-upload-error">
                      {item.error || "Upload failed"}
                    </span>
                  )}
                </div>

                <div className="cf-attachment-actions">
                  {item.status === "uploading" && (
                    <LoaderCircle
                      size={16}
                      className="cf-upload-spinner"
                    />
                  )}

                  {item.status === "error" && (
                    <button
                      type="button"
                      className="cf-attachment-action"
                      title="Retry upload"
                      aria-label="Retry upload"
                      disabled={disabled}
                      onClick={() =>
                        onRetry?.(item.localId)
                      }
                    >
                      <RotateCw size={15} />
                    </button>
                  )}

                  <button
                    type="button"
                    className="cf-attachment-action remove"
                    title="Remove attachment"
                    aria-label="Remove attachment"
                    disabled={disabled}
                    onClick={() =>
                      onRemove?.(item.localId)
                    }
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <button
        type="button"
        className="cf-attach-button"
        title="Attach files"
        aria-label="Attach files"
        disabled={disabled || remaining <= 0}
        onClick={() => inputRef.current?.click()}
      >
        <Paperclip size={21} />

        <span>Attach files</span>

        {attachments.length > 0 && (
          <span className="cf-attachment-count">
            {attachments.length}/{MAX_ATTACHMENTS}
          </span>
        )}
      </button>

      {dragging && (
        <div className="cf-drop-hint">
          Drop your files here
        </div>
      )}

      {error && (
        <div
          className="cf-attachment-error"
          role="alert"
        >
          <span>{error}</span>

          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setError("")}
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
