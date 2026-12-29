import { AppError } from "../utils/AppError.js";

// Runs after verifyToken. Sellers can also buy; admins only manage the platform.
export function verifyBuyer(req, _res, next) {
  if (!req.user) throw new AppError(401, "Please log in to continue");
  if (!["user", "seller"].includes(req.user.role)) {
    throw new AppError(403, "Only buyers and sellers can do this");
  }
  next();
}
