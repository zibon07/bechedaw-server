import express from "express";
import { assistantLimiter } from "../../middleware/rateLimiter.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import { chat } from "./controller.js";

const router = express.Router();

router.post("/chat", verifyToken, assistantLimiter, chat);

export default router;
