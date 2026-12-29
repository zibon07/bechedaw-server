import express from "express";
import { verifyAdmin } from "../../middleware/verifyAdmin.js";
import { verifyBuyer } from "../../middleware/verifyBuyer.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  createReview,
  getAllReviews,
  getFeaturedReviews,
  getMyReviews,
  getSellerReviews,
  removeReview,
} from "./controller.js";

const router = express.Router();

router.get("/featured", getFeaturedReviews);
router.get("/seller/:sellerId", getSellerReviews);

router.post("/", verifyToken, verifyBuyer, createReview);
router.get("/mine", verifyToken, verifyBuyer, getMyReviews);

router.get("/admin", verifyToken, verifyAdmin, getAllReviews);
router.delete("/admin/:id", verifyToken, verifyAdmin, removeReview);

export default router;
