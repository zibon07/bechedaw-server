import express from "express";
import { verifySeller } from "../../middleware/verifySeller.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  createListing,
  deleteMyListing,
  getMyListingById,
  getMyListings,
  updateMyListing,
} from "./controller.js";

const router = express.Router();

router.post("/", verifyToken, verifySeller, createListing);
router.get("/mine", verifyToken, verifySeller, getMyListings);
router.get("/mine/:id", verifyToken, verifySeller, getMyListingById);
router.patch("/mine/:id", verifyToken, verifySeller, updateMyListing);
router.delete("/mine/:id", verifyToken, verifySeller, deleteMyListing);

export default router;
