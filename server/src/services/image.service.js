import sharp from "sharp";

const ALLOWED_FORMATS = new Set([
  "jpeg",
  "png",
  "webp",
]);

const MAX_INPUT_PIXELS = 16_000_000;

const MAX_OUTPUT_BYTES = 100 * 1024;

const createError = (message, statusCode = 400) => {
  const error = new Error(message);

  error.statusCode = statusCode;

  return error;
};

export const processAvatar = async (buffer) => {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw createError("Invalid image file.");
  }

  if (buffer.length > 2 * 1024 * 1024) {
    throw createError(
      "Image exceeds the 2 MB upload limit.",
      413
    );
  }

  try {
    const image = sharp(buffer, {
      limitInputPixels: MAX_INPUT_PIXELS,
      failOn: "warning",
    });

    const metadata = await image.metadata();

    if (!ALLOWED_FORMATS.has(metadata.format)) {
      throw createError(
        "Unsupported image format."
      );
    }

    if (!metadata.width || !metadata.height) {
      throw createError(
        "Invalid image dimensions."
      );
    }

    if (
      metadata.width * metadata.height >
      MAX_INPUT_PIXELS
    ) {
      throw createError(
        "Image dimensions are too large."
      );
    }

    if ((metadata.pages || 1) > 1) {
      throw createError(
        "Animated images are not supported."
      );
    }

    const processedImage = await image
      .rotate()
      .resize(256, 256, {
        fit: "cover",
        position: "centre",
      })
      .webp({
        quality: 75,
        effort: 4,
      })
      .toBuffer();

    if (processedImage.length > MAX_OUTPUT_BYTES) {
      throw createError(
        "Processed image is too large."
      );
    }

    return {
      buffer: processedImage,
      mimeType: "image/webp",
      size: processedImage.length,
      width: 256,
      height: 256,
    };
  } catch (error) {
    if (error.statusCode) {
      throw error;
    }

    throw createError(
      "Unable to process this image. Please upload a valid JPEG, PNG or WebP image."
    );
  }
};