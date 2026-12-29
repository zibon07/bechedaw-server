import express from "express";
import { messageLimiter } from "../../middleware/rateLimiter.js";
import { verifyBuyer } from "../../middleware/verifyBuyer.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  getConversation,
  getConversations,
  getMessages,
  markConversationRead,
  replyToConversation,
  startConversation,
} from "./controller.js";

const router = express.Router();

// Chats are private to the buyer and the seller, so admins have no access.
router.use(verifyToken, verifyBuyer);

router.get("/", getConversations);
router.post("/", messageLimiter, startConversation);
router.get("/:id", getConversation);
router.get("/:id/messages", getMessages);
router.post("/:id/messages", messageLimiter, replyToConversation);
router.patch("/:id/read", markConversationRead);

export default router;
