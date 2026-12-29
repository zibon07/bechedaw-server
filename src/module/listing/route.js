import express from "express";
import { verifySeller } from "../../middleware/verifySeller.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  addListingView,
  createListing,
  deleteMyListing,
  getListingById,
  getListings,
  getMyListingById,
  getMyListings,
  updateMyListing,
} from "./controller.js";

const router = express.Router();

router.get("/", getListings);

router.post("/", verifyToken, verifySeller, createListing);
router.get("/mine", verifyToken, verifySeller, getMyListings);
router.get("/mine/:id", verifyToken, verifySeller, getMyListingById);
router.patch("/mine/:id", verifyToken, verifySeller, updateMyListing);
router.delete("/mine/:id", verifyToken, verifySeller, deleteMyListing);

// Last, so that "mine" is not read as a listing ID.
router.get("/:id", getListingById);
router.post("/:id/view", addListingView);

export default router;
