import express from "express";
import { verifyAdmin } from "../../middleware/verifyAdmin.js";
import { verifyBuyer } from "../../middleware/verifyBuyer.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  createApplication,
  decideApplication,
  getApplications,
  getMyApplication,
  setSellerStatus,
} from "./controller.js";

const router = express.Router();

router.use(verifyToken);

router.post("/", verifyBuyer, createApplication);
router.get("/mine", verifyBuyer, getMyApplication);

router.get("/", verifyAdmin, getApplications);
router.patch("/:id", verifyAdmin, decideApplication);
router.patch("/sellers/:userId", verifyAdmin, setSellerStatus);

export default router;
