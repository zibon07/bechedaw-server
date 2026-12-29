import { AppError } from "../../utils/AppError.js";
import { notify } from "../../utils/notify.js";
import {
  escapeRegex,
  getPagination,
  paginationMeta,
  queryString,
} from "../../utils/query.js";
import { toObjectId, validateBody } from "../../utils/validate.js";
import { getOrderFromDB, updateOrderInDB } from "../order/model.js";
import { findUserIdsInDB } from "../user/model.js";
import { findPaymentsInDB, getPaymentFromDB } from "./model.js";
import { openCheckout, refreshPayment, refundOrder } from "./service.js";

const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded"];

export async function createCheckout(req, res) {
  const { orderId } = validateBody(req.body, {
    orderId: { type: "objectId", label: "Order" },
  });
  const url = await openCheckout(orderId, req.user);
  res.json({ success: true, message: "Payment page ready", data: { url } });
}

// Another buyer's payment is reported as "not found".
async function sendRefreshedOrder(req, res, filter) {
  const payment = await getPaymentFromDB({ ...filter, buyerId: req.user._id });
  if (!payment) throw new AppError(404, "Payment not found");

  await refreshPayment(payment);
  const order = await getOrderFromDB({ _id: payment.orderId });
  res.json({
    success: true,
    data: {
      orderId: order._id,
      status: order.status,
      paymentStatus: order.paymentStatus,
      amount: order.amount,
      title: order.listing.title,
      listingId: order.listingId,
      transactionId: payment.transactionId,
    },
  });
}

export async function verifyCheckout(req, res) {
  const { sessionId } = validateBody(req.body, {
    sessionId: {
      type: "string",
      label: "Session",
      min: 1,
      max: 200,
      pattern: /^cs_[A-Za-z0-9_]+$/,
      patternMessage: "is not valid",
    },
  });
  await sendRefreshedOrder(req, res, { sessionId });
}

export async function recheckPayment(req, res) {
  await sendRefreshedOrder(req, res, {
    orderId: toObjectId(req.params.orderId, "order ID"),
  });
}

async function sendPayments(req, res, filter) {
  const pagination = getPagination(req.query);
  const { payments, total } = await findPaymentsInDB(filter, pagination);
  res.json({ success: true, data: payments, meta: paginationMeta(pagination, total) });
}

function statusFilter(query) {
  return PAYMENT_STATUSES.includes(query.status) ? { status: query.status } : {};
}

export function getMyPayments(req, res) {
  return sendPayments(req, res, { ...statusFilter(req.query), buyerId: req.user._id });
}

// Sellers only see money that was actually received.
export function getSalesPayments(req, res) {
  return sendPayments(req, res, {
    sellerId: req.user._id,
    status: { $in: ["paid", "refunded"] },
  });
}

export async function getAllPayments(req, res) {
  const filter = statusFilter(req.query);
  const search = queryString(req.query.search);
  if (/^[0-9a-fA-F]{24}$/.test(search)) {
    filter.orderId = toObjectId(search);
  } else if (search) {
    filter.$or = [
      { transactionId: { $regex: escapeRegex(search), $options: "i" } },
      { buyerId: { $in: await findUserIdsInDB(search) } },
    ];
  }
  await sendPayments(req, res, filter);
}

export async function resolveRefund(req, res) {
  const _id = toObjectId(req.params.orderId, "order ID");
  const { decision, note } = validateBody(req.body, {
    decision: { type: "enum", label: "Decision", values: ["approved", "rejected"] },
    note: { type: "string", label: "Note", max: 300, optional: true },
  });

  let order = await getOrderFromDB({ _id });
  if (!order) throw new AppError(404, "Order not found");

  if (decision === "approved") {
    order = await refundOrder(order, note);
  } else {
    order = await updateOrderInDB(
      { _id, "refundRequest.status": "requested" },
      {
        "refundRequest.status": "rejected",
        "refundRequest.note": note || null,
        "refundRequest.resolvedAt": new Date(),
      }
    );
    if (!order) throw new AppError(409, "There is no open refund request");
  }

  const reason = note ? ` Note: ${note}` : "";
  await Promise.all([
    notify(order.buyerId, {
      title: decision === "approved" ? "Refund approved" : "Refund declined",
      message:
        decision === "approved"
          ? `Your payment for "${order.listing.title}" was refunded.${reason}`
          : `Your refund request for "${order.listing.title}" was declined.${reason}`,
      link: `/dashboard/user/orders/${order._id}`,
    }),
    notify(order.sellerId, {
      title: decision === "approved" ? "Order refunded" : "Refund request declined",
      message:
        decision === "approved"
          ? `The order for "${order.listing.title}" was refunded to the buyer.`
          : `You can continue with the order for "${order.listing.title}".`,
      link: "/dashboard/seller/sales",
    }),
  ]);
  res.json({
    success: true,
    message: decision === "approved" ? "Order refunded" : "Refund request declined",
    data: order,
  });
}
