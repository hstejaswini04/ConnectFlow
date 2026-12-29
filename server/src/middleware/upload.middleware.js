import multer from "multer";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1,
    fields: 0,
    parts: 1,
  },

  fileFilter: (req, file, callback) => {
    if (!ALLOWED_TYPES.has(file.mimetype)) {
      const error = new Error(
        "Only JPEG, PNG and WebP images are allowed."
      );

      error.statusCode = 400;

      return callback(error);
    }

    callback(null, true);
  },
});

export const uploadAvatar = (req, res, next) => {
  upload.single("avatar")(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      const tooLarge =
        error.code === "LIMIT_FILE_SIZE";

      return res.status(tooLarge ? 413 : 400).json({
        success: false,

        message: tooLarge
          ? "Profile picture must be smaller than 2 MB."
          : "Invalid image upload. Upload one image only.",
      });
    }

    if (error) {
      return next(error);
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a profile picture.",
      });
    }

    next();
  });
};