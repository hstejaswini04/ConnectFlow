
import api from "../api/axios";

const MB = 1024 * 1024;

export const MAX_ATTACHMENTS = 5;

export const ATTACHMENT_LIMITS = {
  image: 10 * MB,
  video: 50 * MB,
  document: 10 * MB,
  audio: 10 * MB,
  voice: 10 * MB,
};

const FILE_CATEGORIES = {
  jpg: "image",
  jpeg: "image",
  png: "image",
  webp: "image",

  mp4: "video",
  webm: "video",

  pdf: "document",
  docx: "document",
  pptx: "document",
  xlsx: "document",
  txt: "document",
  csv: "document",
  zip: "document",

  mp3: "audio",
  wav: "audio",
  m4a: "audio",
  ogg: "audio",
};

export const ACCEPTED_FILE_TYPES =
  Object.keys(FILE_CATEGORIES)
    .map((extension) => `.${extension}`)
    .join(",");

const isValidId = (value) =>
  /^[a-f0-9]{24}$/i.test(String(value || ""));

// FORMAT FILE SIZE

export const formatFileSize = (bytes) => {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB"];

  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );

  return `${Number(
    (bytes / Math.pow(1024, index)).toFixed(1)
  )} ${units[index]}`;
};

// IDENTIFY FILE CATEGORY

export const getFileCategory = (file) => {
  const extension = String(file?.name || "")
    .split(".")
    .pop()
    .toLowerCase();

  return FILE_CATEGORIES[extension] || null;
};

// CLIENT-SIDE VALIDATION

export const validateAttachment = (
  file,
  requestedCategory = null
) => {
  if (!(file instanceof File)) {
    throw new Error("Please select a valid file.");
  }

  if (file.size <= 0) {
    throw new Error("Empty files cannot be uploaded.");
  }

  const detectedCategory = getFileCategory(file);

  if (!detectedCategory) {
    throw new Error("This file type is not supported.");
  }

  let category = detectedCategory;

  if (requestedCategory === "voice") {
    const extension = file.name
      .split(".")
      .pop()
      .toLowerCase();

    const voiceExtensions = [
      "webm",
      "ogg",
      "wav",
      "m4a",
      "mp3",
      "mp4",
    ];

    if (!voiceExtensions.includes(extension)) {
      throw new Error("Unsupported voice recording format.");
    }

    category = "voice";

  } else if (
    requestedCategory &&
    requestedCategory !== detectedCategory
  ) {
    throw new Error("Invalid attachment category.");
  }

  const maxSize = ATTACHMENT_LIMITS[category];

  if (file.size > maxSize) {
    throw new Error(
      `${file.name} exceeds the ${formatFileSize(maxSize)} limit.`
    );
  }

  return {
    file,
    category,
    name: file.name,
    size: file.size,
    mimeType: file.type,
  };
};

// UPLOAD ATTACHMENT

export const uploadAttachment = async (
  conversationId,
  file,
  options = {}
) => {
  if (!isValidId(conversationId)) {
    throw new Error("Invalid conversation.");
  }

  const validated = validateAttachment(
    file,
    options.category
  );

  const formData = new FormData();

  formData.append("file", file);
  formData.append("category", validated.category);

  const response = await api.post(
    `/attachments/${conversationId}`,
    formData,
    {
      headers: {
        "Content-Type": undefined,
      },

      timeout: 180000,

      signal: options.signal,

      onUploadProgress: (event) => {
        if (
          !event.total ||
          typeof options.onProgress !== "function"
        ) {
          return;
        }

        const progress = Math.min(
          100,
          Math.round(
            (event.loaded / event.total) * 100
          )
        );

        options.onProgress(progress);
      },
    }
  );

  const attachment = response.data?.attachment;

  if (!attachment || !isValidId(attachment._id)) {
    throw new Error("Invalid upload response.");
  }

  return attachment;
};

// GET SECURE DOWNLOAD URL

export const getAttachmentDownload = async (
  attachmentId,
  options = {}
) => {
  if (!isValidId(attachmentId)) {
    throw new Error("Invalid attachment.");
  }

  const response = await api.get(
    `/attachments/${attachmentId}/download`,
    {
      signal: options.signal,
    }
  );

  const download = response.data?.download;

  if (!download?.url) {
    throw new Error("Download is unavailable.");
  }

  const url = new URL(download.url);

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    !(
      url.hostname === "cloudinary.com" ||
      url.hostname.endsWith(".cloudinary.com")
    )
  ) {
    throw new Error("Invalid download URL.");
  }

  return download;
};

// DOWNLOAD FILE

export const downloadAttachment = async (
  attachmentId
) => {
  const download = await getAttachmentDownload(
    attachmentId
  );

  const link = document.createElement("a");

  link.href = download.url;
  link.download = download.filename || "attachment";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.referrerPolicy = "no-referrer";

  document.body.appendChild(link);
  link.click();
  link.remove();

  return download.filename;
};

// CANCEL PENDING ATTACHMENT

export const cancelAttachment = async (
  attachmentId
) => {
  if (!isValidId(attachmentId)) {
    throw new Error("Invalid attachment.");
  }

  const response = await api.delete(
    `/attachments/${attachmentId}`
  );

  return response.data;
};

// USER-FRIENDLY ERROR MESSAGE

export const getAttachmentError = (error) => {
  if (
    error?.code === "ERR_CANCELED" ||
    error?.name === "AbortError"
  ) {
    return "Upload cancelled.";
  }

  if (error?.response?.status === 413) {
    return "The selected file is too large.";
  }

  if (error?.response?.status === 429) {
    return "Too many requests. Please try again shortly.";
  }

  if (error?.response?.status === 503) {
    return "Upload service is temporarily unavailable.";
  }

  if (
    error?.code === "ECONNABORTED" ||
    error?.code === "ETIMEDOUT"
  ) {
    return "Upload timed out. Please try again.";
  }

  return (
    error?.response?.data?.message ||
    error?.message ||
    "Attachment operation failed."
  );
};
