
import multer from "multer";

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const MAX_CONCURRENT_UPLOADS = 2;

let activeUploads = 0;

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
    fields: 2,
    fieldSize: 1024,
    fieldNameSize: 50,
    parts: 3,
    headerPairs: 100,
  },
});

export const attachmentUpload = (req, res, next) => {
  if (!req.is("multipart/form-data")) {
    return res.status(415).json({
      message: "Multipart form data is required.",
    });
  }

  if (activeUploads >= MAX_CONCURRENT_UPLOADS) {
    return res.status(503).json({
      message: "Upload service is busy. Please try again.",
    });
  }

  activeUploads += 1;

  let released = false;

  const release = () => {
    if (released) return;

    released = true;
    activeUploads = Math.max(0, activeUploads - 1);
  };

  res.once("finish", release);
  res.once("close", release);

  upload.single("file")(req, res, (error) => {
    if (error) {
      if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
          return res.status(413).json({
            message: "File exceeds the maximum upload size.",
          });
        }

        return res.status(400).json({
          message: "Invalid attachment upload.",
        });
      }

      return res.status(400).json({
        message: "Unable to process the attachment.",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        message: "Please select a file.",
      });
    }

    next();
  });
};
