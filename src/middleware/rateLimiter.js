import { rateLimit } from "express-rate-limit";

function createLimiter(windowMinutes, limit, message, options) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message },
    ...options,
  });
}

export const generalLimiter = createLimiter(
  1,
  200,
  "Too many requests. Please wait a moment and try again."
);

// Counted per account. Runs after verifyToken.
export const assistantLimiter = createLimiter(
  10,
  20,
  "You have sent many messages. Please wait a few minutes and try again.",
  { keyGenerator: (req) => String(req.user._id) }
);

// Counted per account. Runs after verifyToken.
export const messageLimiter = createLimiter(
  1,
  20,
  "You are sending messages too quickly. Please wait a moment.",
  { keyGenerator: (req) => String(req.user._id) }
);
