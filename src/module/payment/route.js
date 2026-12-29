import express from "express";
import { verifyAdmin } from "../../middleware/verifyAdmin.js";
import { verifyBuyer } from "../../middleware/verifyBuyer.js";
import { verifySeller } from "../../middleware/verifySeller.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  createCheckout,
  getAllPayments,
  getMyPayments,
  getSalesPayments,
  recheckPayment,
  resolveRefund,
  verifyCheckout,
} from "./controller.js";

const router = express.Router();

router.use(verifyToken);

router.post("/checkout", verifyBuyer, createCheckout);
router.post("/checkout-verify", verifyBuyer, verifyCheckout);
router.post("/orders/:orderId/recheck", verifyBuyer, recheckPayment);

router.get("/mine", verifyBuyer, getMyPayments);
router.get("/sales", verifySeller, getSalesPayments);
router.get("/admin", verifyAdmin, getAllPayments);
router.patch("/admin/orders/:orderId/refund", verifyAdmin, resolveRefund);

export default router;
