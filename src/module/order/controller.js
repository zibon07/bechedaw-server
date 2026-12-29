import { AppError } from "../../utils/AppError.js";
import { notify } from "../../utils/notify.js";
import { getPagination, paginationMeta, queryString } from "../../utils/query.js";
import { toObjectId, validateBody } from "../../utils/validate.js";
import { getPublicListingFromDB } from "../listing/model.js";
import { closeCheckout } from "../payment/service.js";
import { findUserIdsInDB } from "../user/model.js";
import {
  createOrderInDB,
  findOrdersInDB,
  getOrderDetailsFromDB,
  getOrderFromDB,
  updateOrderInDB,
} from "./model.js";

const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
];
const PAYMENT_STATUSES = ["unpaid", "paid", "failed", "refunded"];

const ADDRESS_SCHEMA = {
  fullName: { type: "string", label: "Full name", min: 2, max: 60 },
  phone: {
    type: "string",
    label: "Phone number",
    pattern: /^\+?[0-9][0-9 -]{6,18}$/,
    patternMessage: "is not valid",
  },
  address: { type: "string", label: "Address", min: 5, max: 200 },
  city: { type: "string", label: "City", min: 2, max: 60 },
  note: { type: "string", label: "Delivery note", max: 300, optional: true },
};

// Email addresses are only shown to admins and, for the buyer, to the seller
// who has to deliver the item.
function hidePrivateFields(order, user) {
  if (user.role === "admin" || !order.seller) return order;
  const seller = { ...order.seller };
  delete seller.email;
  return { ...order, seller };
}

function buildOrderFilter(query) {
  const filter = {};
  if (ORDER_STATUSES.includes(query.status)) filter.status = query.status;
  if (PAYMENT_STATUSES.includes(query.paymentStatus)) {
    filter.paymentStatus = query.paymentStatus;
  }
  if (query.refund === "requested") filter["refundRequest.status"] = "requested";
  return filter;
}

async function sendOrders(req, res, filter) {
  const pagination = getPagination(req.query);
  const { orders, total } = await findOrdersInDB(filter, pagination);
  res.json({
    success: true,
    data: orders.map((order) => hidePrivateFields(order, req.user)),
    meta: paginationMeta(pagination, total),
  });
}

export async function createOrder(req, res) {
  const { listingId } = validateBody(req.body, {
    listingId: { type: "objectId", label: "Listing" },
  });
  const shippingAddress = validateBody(req.body.shippingAddress, ADDRESS_SCHEMA);

  const listing = await getPublicListingFromDB(listingId);
  if (!listing) throw new AppError(404, "This listing is no longer available");
  if (listing.sellerId.equals(req.user._id)) {
    throw new AppError(400, "You cannot buy your own listing");
  }

  // The price always comes from the database, never from the request.
  const details = {
    amount: listing.price,
    shippingAddress,
    listing: {
      title: listing.title,
      image: listing.images?.[0] ?? null,
      condition: listing.condition,
    },
  };

  // Coming back to checkout continues the unpaid order instead of adding another.
  const unpaidOrder = await updateOrderInDB(
    {
      buyerId: req.user._id,
      listingId,
      status: "pending",
      paymentStatus: { $in: ["unpaid", "failed"] },
    },
    details
  );
  if (unpaidOrder) {
    return res.json({ success: true, message: "Order updated", data: unpaidOrder });
  }

  const order = await createOrderInDB({
    buyerId: req.user._id,
    sellerId: listing.sellerId,
    listingId,
    ...details,
    status: "pending",
    paymentStatus: "unpaid",
  });
  res.status(201).json({ success: true, message: "Order created", data: order });
}

export function getMyOrders(req, res) {
  return sendOrders(req, res, {
    ...buildOrderFilter(req.query),
    buyerId: req.user._id,
  });
}

// Sellers see an order once it has been paid for.
export function getMySales(req, res) {
  return sendOrders(req, res, {
    ...buildOrderFilter({ ...req.query, paymentStatus: undefined }),
    sellerId: req.user._id,
    paymentStatus: { $in: ["paid", "refunded"] },
  });
}

function getDate(value) {
  const text = queryString(value, 30);
  const date = /^\d{4}-\d{2}-\d{2}/.test(text) ? new Date(text) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

export async function getAllOrders(req, res) {
  const filter = buildOrderFilter(req.query);
  for (const field of ["buyerId", "sellerId"]) {
    if (queryString(req.query[field])) {
      filter[field] = toObjectId(req.query[field], "user ID");
    }
  }

  const search = queryString(req.query.search);
  if (/^[0-9a-fA-F]{24}$/.test(search)) {
    const id = toObjectId(search);
    filter.$or = [{ _id: id }, { buyerId: id }, { sellerId: id }];
  } else if (/^#[0-9a-fA-F]{8}$/.test(search)) {
    // The short order number shown on receipts is the end of the order ID.
    filter.$expr = {
      $regexMatch: {
        input: { $toString: "$_id" },
        regex: `${search.slice(1).toLowerCase()}$`,
      },
    };
  } else if (search) {
    const userIds = await findUserIdsInDB(search);
    filter.$or = [{ buyerId: { $in: userIds } }, { sellerId: { $in: userIds } }];
  }

  // "to" is exclusive, so the client decides where the user's day ends.
  const from = getDate(req.query.from);
  const to = getDate(req.query.to);
  if (from || to) {
    filter.createdAt = { ...(from && { $gte: from }), ...(to && { $lt: to }) };
  }

  await sendOrders(req, res, filter);
}

function isBuyer(order, user) {
  return order.buyerId.equals(user._id);
}

// Suspended sellers lose access to their sales, just like the seller routes.
function isApprovedSeller(user) {
  return user.role === "seller" && user.sellerStatus === "approved";
}

function isSeller(order, user) {
  return (
    isApprovedSeller(user) &&
    order.sellerId.equals(user._id) &&
    order.paymentStatus !== "unpaid"
  );
}

export async function getOrderById(req, res) {
  const order = await getOrderDetailsFromDB(toObjectId(req.params.id, "order ID"));
  const canView =
    order &&
    (req.user.role === "admin" || isBuyer(order, req.user) || isSeller(order, req.user));
  if (!canView) throw new AppError(404, "Order not found");
  res.json({ success: true, data: hidePrivateFields(order, req.user) });
}

// Explains why a conditional update matched nothing.
async function throwOrderConflict(filter, message) {
  if (await getOrderFromDB(filter)) throw new AppError(409, message);
  throw new AppError(404, "Order not found");
}

export async function cancelOrder(req, res) {
  const owned = { _id: toObjectId(req.params.id, "order ID"), buyerId: req.user._id };
  const current = await getOrderFromDB(owned);
  if (!current) throw new AppError(404, "Order not found");

  // The payment page must be closed first, or the buyer could still pay there.
  if (current.status === "pending") await closeCheckout(current);

  const order = await updateOrderInDB(
    { ...owned, status: "pending", paymentStatus: { $in: ["unpaid", "failed"] } },
    { status: "cancelled" }
  );
  if (!order) {
    await throwOrderConflict(owned, "Only an unpaid order can be cancelled");
  }
  res.json({ success: true, message: "Order cancelled", data: order });
}

export async function shipOrder(req, res) {
  const owned = { _id: toObjectId(req.params.id, "order ID"), sellerId: req.user._id };
  const order = await updateOrderInDB(
    {
      ...owned,
      status: "confirmed",
      paymentStatus: "paid",
      "refundRequest.status": { $ne: "requested" },
    },
    { status: "shipped" }
  );
  if (!order) {
    await throwOrderConflict(
      owned,
      "Only a paid order without an open refund request can be shipped"
    );
  }
  await notify(order.buyerId, {
    title: "Order shipped",
    message: `"${order.listing.title}" is on its way to you.`,
    link: `/dashboard/orders/${order._id}`,
  });
  res.json({ success: true, message: "Order marked as shipped", data: order });
}

// Either side can confirm the delivery once the item has been shipped.
export async function deliverOrder(req, res) {
  const owned = {
    _id: toObjectId(req.params.id, "order ID"),
    $or: [
      { buyerId: req.user._id },
      ...(isApprovedSeller(req.user) ? [{ sellerId: req.user._id }] : []),
    ],
  };
  const order = await updateOrderInDB(
    { ...owned, status: "shipped" },
    { status: "delivered" }
  );
  if (!order) await throwOrderConflict(owned, "Only a shipped order can be delivered");

  const byBuyer = isBuyer(order, req.user);
  await notify(byBuyer ? order.sellerId : order.buyerId, {
    title: "Order delivered",
    message: `"${order.listing.title}" was marked as delivered.`,
    link: byBuyer ? "/dashboard/seller/sales" : `/dashboard/orders/${order._id}`,
  });
  res.json({ success: true, message: "Order marked as delivered", data: order });
}

export async function requestRefund(req, res) {
  const owned = { _id: toObjectId(req.params.id, "order ID"), buyerId: req.user._id };
  const { reason } = validateBody(req.body, {
    reason: { type: "string", label: "Reason", min: 10, max: 500 },
  });
  const order = await updateOrderInDB(
    { ...owned, paymentStatus: "paid", refundRequest: { $exists: false } },
    { refundRequest: { status: "requested", reason, requestedAt: new Date() } }
  );
  if (!order) {
    await throwOrderConflict(owned, "A refund cannot be requested for this order");
  }
  await notify(order.sellerId, {
    title: "Refund requested",
    message: `The buyer asked for a refund for "${order.listing.title}".`,
    link: "/dashboard/seller/sales",
  });
  res.json({
    success: true,
    message: "Refund requested. An admin will review it.",
    data: order,
  });
}
