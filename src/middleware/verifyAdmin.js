import { AppError } from "../utils/AppError.js";

// Runs after verifyToken.
export function verifyAdmin(req, _res, next) {
  if (!req.user) throw new AppError(401, "Please log in to continue");
  if (req.user.role !== "admin") throw new AppError(403, "Admin access is required");
  next();
}
