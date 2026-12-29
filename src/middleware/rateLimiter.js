import { rateLimit } from "express-rate-limit";

function createLimiter(windowMinutes, limit, message) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message },
  });
}

export const generalLimiter = createLimiter(
  1,
  200,
  "Too many requests. Please wait a moment and try again."
);
