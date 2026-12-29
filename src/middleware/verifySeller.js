import { AppError } from "../utils/AppError.js";

// Runs after verifyToken. Only sellers approved by an admin may continue.
export function verifySeller(req, _res, next) {
  if (!req.user) throw new AppError(401, "Please log in to continue");
  if (req.user.role !== "seller") throw new AppError(403, "Seller access is required");
  if (req.user.sellerStatus !== "approved") {
    throw new AppError(403, "Your seller account has not been approved");
  }
  next();
}
