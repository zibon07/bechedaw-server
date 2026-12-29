import express from "express";
import { verifyAdmin } from "../../middleware/verifyAdmin.js";
import { verifySeller } from "../../middleware/verifySeller.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  addListingView,
  createListing,
  deleteMyListing,
  getAllListings,
  getListingById,
  getListings,
  getMyListingById,
  getMyListings,
  removeListing,
  reviewListing,
  setFeatured,
  updateMyListing,
} from "./controller.js";

const router = express.Router();

router.get("/", getListings);

router.post("/", verifyToken, verifySeller, createListing);
router.get("/mine", verifyToken, verifySeller, getMyListings);
router.get("/mine/:id", verifyToken, verifySeller, getMyListingById);
router.patch("/mine/:id", verifyToken, verifySeller, updateMyListing);
router.delete("/mine/:id", verifyToken, verifySeller, deleteMyListing);

router.get("/admin", verifyToken, verifyAdmin, getAllListings);
router.patch("/admin/:id/status", verifyToken, verifyAdmin, reviewListing);
router.patch("/admin/:id/featured", verifyToken, verifyAdmin, setFeatured);
router.delete("/admin/:id", verifyToken, verifyAdmin, removeListing);

// Last, so that "mine" and "admin" are not read as listing IDs.
router.get("/:id", getListingById);
router.post("/:id/view", addListingView);

export default router;
