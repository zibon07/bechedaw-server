import { connectDB } from "../config/db.js";

export async function databaseMiddleware(_req, res, next) {
  try {
    await connectDB();
  } catch (error) {
    console.error("MongoDB connection error:", error.message);
    return res.status(503).json({
      success: false,
      message: "The service is temporarily unavailable. Please try again.",
    });
  }
  next();
}
