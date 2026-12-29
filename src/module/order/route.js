import express from "express";
import { verifyAdmin } from "../../middleware/verifyAdmin.js";
import { verifyBuyer } from "../../middleware/verifyBuyer.js";
import { verifySeller } from "../../middleware/verifySeller.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  cancelOrder,
  createOrder,
  deliverOrder,
  getAllOrders,
  getMyOrders,
  getMySales,
  getOrderById,
  requestRefund,
  shipOrder,
} from "./controller.js";

const router = express.Router();

router.use(verifyToken);

router.post("/", verifyBuyer, createOrder);
router.get("/mine", verifyBuyer, getMyOrders);
router.get("/sales", verifySeller, getMySales);
router.get("/admin", verifyAdmin, getAllOrders);

router.get("/:id", getOrderById);
router.patch("/:id/cancel", verifyBuyer, cancelOrder);
router.patch("/:id/ship", verifySeller, shipOrder);
router.patch("/:id/deliver", verifyBuyer, deliverOrder);
router.post("/:id/refund-request", verifyBuyer, requestRefund);

export default router;
