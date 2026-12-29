import express from "express";
import { verifyAdmin } from "../../middleware/verifyAdmin.js";
import { verifyBuyer } from "../../middleware/verifyBuyer.js";
import { verifySeller } from "../../middleware/verifySeller.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import { getAdminOverview, getSellerOverview, getUserOverview } from "./controller.js";

const router = express.Router();

router.use(verifyToken);

router.get("/user", verifyBuyer, getUserOverview);
router.get("/seller", verifySeller, getSellerOverview);
router.get("/admin", verifyAdmin, getAdminOverview);

export default router;
