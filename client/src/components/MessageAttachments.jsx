import "../styles/inline-media.css";
import "../styles/voice-playback.css";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  FileText,
  Image,
  Film,
  Music,
  Mic,
  Download,
  Play,
  Eye,
  X,
  LoaderCircle,
  RotateCw,
} from "lucide-react";

import {
  getAttachmentDownload,
  downloadAttachment,
  formatFileSize,
  getAttachmentError,
} from "../services/attachment.service";

import "../styles/message-attachments.css";

const CATEGORY_ICONS = {
  image: Image,
  video: Film,
  document: FileText,
  audio: Music,
  voice: Mic,
};

const formatDuration = (seconds) => {
  if (
    !Number.isFinite(seconds) ||
    seconds < 0
  ) {
    return "";
  }

  const total = Math.floor(seconds);

  return `${Math.floor(total / 60)}:${String(
    total % 60
  ).padStart(2, "0")}`;
};

function AttachmentCard({ attachment }) {
  const [previewUrl, setPreviewUrl] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const [downloading, setDownloading] =
    useState(false);

  const [error, setError] =
    useState("");

  const controllerRef = useRef(null);
  const objectUrlRef = useRef(null);
  const mountedRef = useRef(false);

  const attachmentId = attachment._id;

  const category = attachment.category;

  const Icon =
    CATEGORY_ICONS[category] || FileText;

  const isImage = category === "image";
  const isVideo = category === "video";

  const isAudio =
    category === "audio" ||
    category === "voice";

  const canPreview =
    isImage || isVideo || isAudio;

  const duration = formatDuration(
    attachment.duration
  );

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      controllerRef.current?.abort();

      if (objectUrlRef.current) {
        URL.revokeObjectURL(
          objectUrlRef.current
        );

        objectUrlRef.current = null;
      }
    };
  }, []);

  const closePreview = () => {
    controllerRef.current?.abort();

    controllerRef.current = null;

    if (objectUrlRef.current) {
      URL.revokeObjectURL(
        objectUrlRef.current
      );

      objectUrlRef.current = null;
    }

    setPreviewUrl("");
    setLoading(false);
  };

  const handlePreview = async () => {
    if (loading || !canPreview) return;

    closePreview();

    const controller =
      new AbortController();

    controllerRef.current = controller;

    setLoading(true);
    setError("");

    try {
      const download =
        await getAttachmentDownload(
          attachmentId,
          {
            signal: controller.signal,
          }
        );

      const response = await fetch(
        download.url,
        {
          signal: controller.signal,
          credentials: "omit",
          referrerPolicy: "no-referrer",
          cache: "no-store",
        }
      );

      if (!response.ok) {
        throw new Error(
          "Unable to load media preview."
        );
      }

      const blob = await response.blob();

      if (
        !mountedRef.current ||
        controller.signal.aborted
      ) {
        return;
      }

      const url = URL.createObjectURL(blob);

      objectUrlRef.current = url;

      setPreviewUrl(url);

    } catch (err) {
      if (
        mountedRef.current &&
        !controller.signal.aborted
      ) {
        setError(
          getAttachmentError(err)
        );
      }

    } finally {
      if (
        mountedRef.current &&
        controllerRef.current === controller
      ) {
        setLoading(false);
      }
    }
  };

  const handleDownload = async () => {
    if (downloading) return;

    setDownloading(true);
    setError("");

    try {
      await downloadAttachment(
        attachmentId
      );

    } catch (err) {
      if (mountedRef.current) {
        setError(
          getAttachmentError(err)
        );
      }

    } finally {
      if (mountedRef.current) {
        setDownloading(false);
      }
    }
  };


  const autoImageRef = useRef(null);
  const autoImageStarted = useRef(false);

  useEffect(() => {
    if (!isImage || autoImageStarted.current) return;

    const element = autoImageRef.current;

    if (!element) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries.some((entry) => entry.isIntersecting) &&
          !autoImageStarted.current
        ) {
          autoImageStarted.current = true;
          observer.disconnect();

          void handlePreview();
        }
      },
      { rootMargin: "100px" }
    );

    observer.observe(element);

    return () => observer.disconnect();
  }, [isImage, attachment._id]);

  const handleMediaError = () => {
    closePreview();

    setError(
      "Preview unavailable. Try downloading the file."
    );
  };

  return (
    <div className={`cf-media-card ${category === "voice" ? "cf-voice-message" : ""}`}>
      {previewUrl && (
        <div className="cf-media-preview">
          <button
            type="button"
            className="cf-media-close"
            aria-label="Close preview"
            title="Close preview"
            onClick={closePreview}
          >
            <X size={16} />
          </button>

          {isImage && (
            <img
              src={previewUrl}
              alt={attachment.originalName}
              draggable={false}
              onError={handleMediaError}
            />
          )}

          {isVideo && (
            <video
              src={previewUrl}
              controls
              playsInline
              preload="metadata"
              onError={handleMediaError}
            />
          )}

          {isAudio && (
            <audio
              src={previewUrl}
              controls
              preload="metadata"
              onError={handleMediaError}
            />
          )}
        </div>
      )}

      <div ref={autoImageRef} className="cf-media-information">
        <div
          className={`cf-media-icon cf-media-${category}`}
        >
          <Icon size={23} />
        </div>

        <div className="cf-media-details">
          <span
            className="cf-media-name"
            title={attachment.originalName}
          >
            {category === "voice"
              ? "Voice message"
              : attachment.originalName}
          </span>

          <span className="cf-media-size">
            {formatFileSize(attachment.size)}

            {duration && ` Â· ${duration}`}
          </span>
        </div>

        <div className="cf-media-actions">
          {canPreview && !previewUrl && (
            <button
              type="button"
              className="cf-media-action"
              disabled={loading}
              title={
                isImage
                  ? "View image"
                  : "Play media"
              }
              aria-label={
                isImage
                  ? "View image"
                  : "Play media"
              }
              onClick={handlePreview}
            >
              {loading ? (
                <LoaderCircle
                  size={18}
                  className="cf-media-spinner"
                />
              ) : isImage ? (
                <Eye size={18} />
              ) : (
                <Play size={18} />
              )}
            </button>
          )}

          <button
            type="button"
            className="cf-media-action"
            disabled={downloading}
            title="Download attachment"
            aria-label="Download attachment"
            onClick={handleDownload}
          >
            {downloading ? (
              <LoaderCircle
                size={18}
                className="cf-media-spinner"
              />
            ) : (
              <Download size={18} />
            )}
          </button>
        </div>
      </div>

      {loading && (
        <div
          className="cf-media-loading"
          role="status"
        >
          Loading preview...

          <button
            type="button"
            onClick={closePreview}
          >
            Cancel
          </button>
        </div>
      )}

      {error && (
        <div
          className="cf-media-error"
          role="alert"
        >
          <span>{error}</span>

          {canPreview && (
            <button
              type="button"
              title="Retry preview"
              aria-label="Retry preview"
              onClick={handlePreview}
              disabled={loading}
            >
              <RotateCw size={14} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function MessageAttachments({
  message,
}) {
  if (
    !message ||
    message.deletedAt ||
    !Array.isArray(message.attachments)
  ) {
    return null;
  }

  const attachments =
    message.attachments.filter(
      (attachment) =>
        attachment &&
        typeof attachment === "object" &&
        attachment._id &&
        attachment.status === "attached"
    );

  if (!attachments.length) {
    return null;
  }

  return (
    <div className="cf-message-attachments">
      {attachments.map((attachment) => (
        <AttachmentCard
          key={attachment._id}
          attachment={attachment}
        />
      ))}
    </div>
  );
}
