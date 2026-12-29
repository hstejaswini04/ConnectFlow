import { useState } from "react";
import { createPortal } from "react-dom";
import Cropper from "react-easy-crop";

import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  RotateCw,
  Check,
  LoaderCircle,
} from "lucide-react";

import { cropAvatar } from "../utils/cropAvatar.js";

import "../styles/avatar-crop.css";

export default function AvatarCropModal({
  image,
  onClose,
  onApply,
}) {
  const [crop, setCrop] = useState({
    x: 0,
    y: 0,
  });

  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  const [croppedAreaPixels, setCroppedAreaPixels] =
    useState(null);

  const [processing, setProcessing] =
    useState(false);

  const [error, setError] = useState("");

  const handleReset = () => {
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setRotation(0);
    setError("");
  };

  const handleApply = async () => {
    if (!croppedAreaPixels || processing) {
      return;
    }

    setProcessing(true);
    setError("");

    try {
      const file = await cropAvatar(
        image,
        croppedAreaPixels,
        rotation
      );

      await onApply(file);
    } catch (err) {
      setError(
        err.message ||
          "Unable to process your image."
      );
    } finally {
      setProcessing(false);
    }
  };

  return createPortal(
    <div className="cf-crop-overlay">
      <section
        className="cf-crop-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="crop-title"
      >
        <header className="cf-crop-header">
          <div>
            <h2 id="crop-title">
              Adjust profile picture
            </h2>

            <p>
              Drag, zoom or rotate your image.
            </p>
          </div>

          <button
            type="button"
            className="cf-crop-icon"
            aria-label="Close image editor"
            disabled={processing}
            onClick={onClose}
          >
            <X size={22} />
          </button>
        </header>

        <div className="cf-crop-area">
          <Cropper
            image={image}
            crop={crop}
            zoom={zoom}
            rotation={rotation}
            aspect={1}
            cropShape="round"
            showGrid={false}
            minZoom={1}
            maxZoom={3}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onRotationChange={setRotation}
            onCropComplete={(_, pixels) =>
              setCroppedAreaPixels(pixels)
            }
          />
        </div>

        <div className="cf-crop-controls">
          <label htmlFor="avatar-zoom">
            Zoom
          </label>

          <div className="cf-crop-slider">
            <ZoomOut size={20} />

            <input
              id="avatar-zoom"
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              disabled={processing}
              onChange={(event) =>
                setZoom(Number(event.target.value))
              }
            />

            <ZoomIn size={20} />
          </div>

          <span className="cf-crop-zoom-value">
            {zoom.toFixed(1)}x
          </span>

          <div className="cf-crop-rotation">
            <button
              type="button"
              disabled={processing}
              onClick={() =>
                setRotation(
                  (value) => (value + 270) % 360
                )
              }
            >
              <RotateCcw size={18} />
              Rotate left
            </button>

            <button
              type="button"
              disabled={processing}
              onClick={() =>
                setRotation(
                  (value) => (value + 90) % 360
                )
              }
            >
              <RotateCw size={18} />
              Rotate right
            </button>
          </div>

          <button
            type="button"
            className="cf-crop-reset"
            disabled={processing}
            onClick={handleReset}
          >
            Reset adjustments
          </button>

          {error && (
            <p
              className="cf-crop-error"
              role="alert"
            >
              {error}
            </p>
          )}
        </div>

        <footer className="cf-crop-footer">
          <button
            type="button"
            className="cf-crop-cancel"
            disabled={processing}
            onClick={onClose}
          >
            Cancel
          </button>

          <button
            type="button"
            className="cf-crop-apply"
            disabled={
              processing || !croppedAreaPixels
            }
            onClick={handleApply}
          >
            {processing ? (
              <LoaderCircle
                size={18}
                className="cf-profile-spin"
              />
            ) : (
              <Check size={18} />
            )}

            {processing
              ? "Processing..."
              : "Apply picture"}
          </button>
        </footer>
      </section>
    </div>,
    document.body
  );
}