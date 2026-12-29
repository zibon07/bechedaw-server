import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { getNotifications, markAllAsRead, markAsRead } from "./controller.js";

const router = express.Router();

router.use(verifyToken);

router.get("/", getNotifications);
router.patch("/read-all", markAllAsRead);
router.patch("/:id/read", markAsRead);

export default router;
