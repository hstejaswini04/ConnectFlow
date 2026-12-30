
import path from "node:path";
import { fileTypeFromBuffer } from "file-type";

const MB = 1024 * 1024;

export const ATTACHMENT_LIMITS = Object.freeze({
  image: 10 * MB,
  video: 50 * MB,
  document: 20 * MB,
  audio: 10 * MB,
  voice: 10 * MB,
});

const FILE_RULES = Object.freeze({
  jpg: ["image", ["jpg"]],
  jpeg: ["image", ["jpg"]],
  png: ["image", ["png"]],
  webp: ["image", ["webp"]],

  mp4: ["video", ["mp4"]],
  webm: ["video", ["webm"]],

  pdf: ["document", ["pdf"]],
  docx: ["document", ["docx"]],
  pptx: ["document", ["pptx"]],
  xlsx: ["document", ["xlsx"]],
  zip: ["document", ["zip"]],
  txt: ["document", []],
  csv: ["document", []],

  mp3: ["audio", ["mp3"]],
  wav: ["audio", ["wav"]],
  m4a: ["audio", ["m4a", "mp4"]],
  ogg: ["audio", ["ogg", "oga", "opus"]],
});

const createError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const sanitizeFilename = (filename) => {
  const normalized = String(filename || "")
    .replace(/\\/g, "/");

  const safeName = path.posix
    .basename(normalized)
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[<>:"|?*]/g, "_")
    .trim();

  if (
    !safeName ||
    safeName === "." ||
    safeName === ".." ||
    safeName.length > 255
  ) {
    throw createError("Invalid attachment filename.");
  }

  return safeName;
};

const validateTextFile = (buffer) => {
  try {
    const decoder = new TextDecoder("utf-8", {
      fatal: true,
    });

    const text = decoder.decode(buffer);

    if (
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(
        text
      )
    ) {
      throw new Error("Binary content detected.");
    }
  } catch {
    throw createError(
      "Text files must contain valid UTF-8 text."
    );
  }
};

export const validateAttachment = async (
  file,
  requestedCategory = null
) => {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw createError("Please select a valid file.");
  }

  const size = file.buffer.length;

  if (size === 0) {
    throw createError("Empty files are not allowed.");
  }

  if (size > 50 * MB) {
    throw createError("File exceeds the upload limit.", 413);
  }

  const originalName = sanitizeFilename(
    file.originalname
  );

  const extension = path
    .extname(originalName)
    .slice(1)
    .toLowerCase();

  if (!Object.hasOwn(FILE_RULES, extension)) {
    throw createError(
      "This file type is not supported.",
      415
    );
  }

  const [defaultCategory, allowedTypes] =
    FILE_RULES[extension];

  let category = defaultCategory;

  if (requestedCategory === "voice") {
    if (
      !["webm", "ogg", "wav", "m4a", "mp3", "mp4"]
        .includes(extension)
    ) {
      throw createError(
        "Unsupported voice recording format.",
        415
      );
    }

    category = "voice";
  } else if (
    requestedCategory &&
    requestedCategory !== defaultCategory
  ) {
    throw createError(
      "Attachment category does not match the file."
    );
  }

  if (size > ATTACHMENT_LIMITS[category]) {
    throw createError(
      `Maximum file size is ${
        ATTACHMENT_LIMITS[category] / MB
      } MB.`,
      413
    );
  }

  let detected;

  try {
    detected = await fileTypeFromBuffer(file.buffer);
  } catch {
    throw createError(
      "Unable to identify the file contents.",
      415
    );
  }

  let mimeType;

  if (["txt", "csv"].includes(extension)) {
    if (detected) {
      throw createError(
        "File contents do not match the extension.",
        415
      );
    }

    validateTextFile(file.buffer);

    mimeType =
      extension === "csv"
        ? "text/csv"
        : "text/plain";
  } else {
    if (
      !detected ||
      !allowedTypes.includes(detected.ext)
    ) {
      throw createError(
        "File contents do not match the extension.",
        415
      );
    }

    mimeType = detected.mime;
  }

  const resourceType =
    category === "image"
      ? "image"
      : ["video", "audio", "voice"].includes(category)
        ? "video"
        : "raw";

  return {
    originalName,
    extension,
    category,
    mimeType,
    size,
    resourceType,
  };
};
