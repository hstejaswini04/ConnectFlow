
import { randomUUID } from "node:crypto";
import { requireCloudinary } from "../config/cloudinary.js";

const DELIVERY_TYPE = "authenticated";

const RESOURCE_TYPES = new Set([
  "image",
  "video",
  "raw",
]);

const createError = (message, statusCode = 502) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const validateStorage = (storage) => {
  if (
    !storage ||
    typeof storage.publicId !== "string" ||
    !storage.publicId.startsWith("connectflow/attachments/") ||
    !RESOURCE_TYPES.has(storage.resourceType) ||
    storage.deliveryType !== DELIVERY_TYPE
  ) {
    throw createError(
      "Invalid attachment storage reference.",
      400
    );
  }
};

export const uploadAttachmentFile = async (
  buffer,
  metadata
) => {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw createError("Invalid attachment buffer.", 400);
  }

  if (!RESOURCE_TYPES.has(metadata?.resourceType)) {
    throw createError("Invalid storage resource type.", 400);
  }

  if (!/^[a-z0-9]{1,10}$/.test(metadata.extension || "")) {
    throw createError("Invalid file extension.", 400);
  }

  const cloudinary = requireCloudinary();

  const uniqueId = randomUUID();

  const publicId =
    metadata.resourceType === "raw"
      ? `connectflow/attachments/${uniqueId}.${metadata.extension}`
      : `connectflow/attachments/${uniqueId}`;

  const result = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        public_id: publicId,
        resource_type: metadata.resourceType,
        type: DELIVERY_TYPE,
        overwrite: false,
        use_filename: false,
        unique_filename: false,
        timeout: 120000,
      },
      (error, uploaded) => {
        if (error || !uploaded) {
          reject(
            createError("Unable to upload attachment.")
          );
          return;
        }

        resolve(uploaded);
      }
    );

    stream.once("error", () => {
      reject(
        createError("Attachment upload stream failed.")
      );
    });

    stream.end(buffer);
  });

  const storage = {
    publicId: result.public_id,
    resourceType: result.resource_type,
    deliveryType: result.type,
    format: result.format || metadata.extension,
  };

  validateStorage(storage);

  return {
    storage,
    size: result.bytes || buffer.length,
    width: result.width || null,
    height: result.height || null,
    duration: Number.isFinite(result.duration)
      ? result.duration
      : null,
  };
};

export const deleteAttachmentFile = async (storage) => {
  validateStorage(storage);

  const cloudinary = requireCloudinary();

  try {
    const result = await cloudinary.uploader.destroy(
      storage.publicId,
      {
        resource_type: storage.resourceType,
        type: DELIVERY_TYPE,
        invalidate: true,
      }
    );

    if (
      result.result !== "ok" &&
      result.result !== "not found"
    ) {
      throw new Error("Unexpected deletion result.");
    }

    return true;
  } catch {
    throw createError(
      "Unable to remove stored attachment."
    );
  }
};
