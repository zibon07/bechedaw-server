import express from "express";
import { verifyAdmin } from "../../middleware/verifyAdmin.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  getMe,
  getUserById,
  getUsers,
  promoteToSeller,
  setBanStatus,
  updateMe,
} from "./controller.js";

const router = express.Router();

router.use(verifyToken);

router.get("/me", getMe);
router.patch("/me", updateMe);

router.get("/", verifyAdmin, getUsers);
router.get("/:id", verifyAdmin, getUserById);
router.patch("/:id/ban", verifyAdmin, setBanStatus);
router.patch("/:id/promote", verifyAdmin, promoteToSeller);

export default router;
