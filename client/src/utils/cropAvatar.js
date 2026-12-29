const loadImage = (source) =>
  new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = () => resolve(image);

    image.onerror = () =>
      reject(new Error("Unable to load image."));

    image.src = source;
  });

export const cropAvatar = async (
  imageSource,
  pixelCrop,
  rotation = 0
) => {
  const image = await loadImage(imageSource);

  const width = image.naturalWidth;
  const height = image.naturalHeight;

  if (
    !width ||
    !height ||
    width * height > 16_000_000
  ) {
    throw new Error(
      "Image dimensions are too large or invalid."
    );
  }

  if (
    !pixelCrop ||
    !Number.isFinite(pixelCrop.x) ||
    !Number.isFinite(pixelCrop.y) ||
    !Number.isFinite(pixelCrop.width) ||
    !Number.isFinite(pixelCrop.height) ||
    pixelCrop.width <= 0 ||
    pixelCrop.height <= 0
  ) {
    throw new Error("Invalid crop area.");
  }

  const radians = (rotation * Math.PI) / 180;

  const rotatedWidth = Math.round(
    Math.abs(Math.cos(radians) * width) +
      Math.abs(Math.sin(radians) * height)
  );

  const rotatedHeight = Math.round(
    Math.abs(Math.sin(radians) * width) +
      Math.abs(Math.cos(radians) * height)
  );

  const canvas = document.createElement("canvas");

  canvas.width = 256;
  canvas.height = 256;

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error(
      "Image processing is not supported."
    );
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";

  context.scale(
    256 / pixelCrop.width,
    256 / pixelCrop.height
  );

  context.translate(
    -pixelCrop.x,
    -pixelCrop.y
  );

  context.translate(
    rotatedWidth / 2,
    rotatedHeight / 2
  );

  context.rotate(radians);

  context.drawImage(
    image,
    -width / 2,
    -height / 2,
    width,
    height
  );

  const blob = await new Promise(
    (resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (!result) {
            reject(
              new Error(
                "Unable to export cropped image."
              )
            );

            return;
          }

          resolve(result);
        },
        "image/webp",
        0.9
      );
    }
  );

  const extension =
    blob.type === "image/webp"
      ? "webp"
      : "png";

  return new File(
    [blob],
    `profile-picture.${extension}`,
    {
      type: blob.type,
      lastModified: Date.now(),
    }
  );
};