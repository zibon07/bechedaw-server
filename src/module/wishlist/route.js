import express from "express";
import { verifyBuyer } from "../../middleware/verifyBuyer.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  addToWishlist,
  getWishlist,
  getWishlistIds,
  removeFromWishlist,
} from "./controller.js";

const router = express.Router();

router.use(verifyToken, verifyBuyer);

router.get("/", getWishlist);
router.get("/ids", getWishlistIds);
router.put("/:listingId", addToWishlist);
router.delete("/:listingId", removeFromWishlist);

export default router;
