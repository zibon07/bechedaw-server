import { AppError } from "../utils/AppError.js";

export function notFound(req, _res, next) {
  next(new AppError(404, `Route not found: ${req.method} ${req.path}`));
}

export function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);

  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
      ...(error.errors && { errors: error.errors }),
    });
  }

  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, message: "Invalid JSON in request" });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({ success: false, message: "Request is too large" });
  }
  if (error.code === 11000) {
    return res.status(409).json({ success: false, message: "This record already exists" });
  }

  // Internal details are logged, never sent to the client.
  console.error("Unhandled error:", error);
  res.status(500).json({
    success: false,
    message: "Something went wrong. Please try again.",
  });
}
