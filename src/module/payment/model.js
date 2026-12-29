import { getDB } from "../../config/db.js";

function paymentCollection() {
  return getDB().collection("payments");
}

const JOIN_PEOPLE = [
  {
    $lookup: {
      from: "users",
      localField: "buyerId",
      foreignField: "_id",
      pipeline: [{ $project: { name: 1, email: 1 } }],
      as: "buyer",
    },
  },
  {
    $lookup: {
      from: "users",
      localField: "sellerId",
      foreignField: "_id",
      pipeline: [{ $project: { name: 1, businessName: 1 } }],
      as: "seller",
    },
  },
  { $set: { buyer: { $first: "$buyer" }, seller: { $first: "$seller" } } },
  // The session link is only for the buyer who is checking out.
  { $unset: ["sessionId", "sessionUrl", "gatewayResponse", "attempt"] },
];

export function getPaymentFromDB(filter) {
  return paymentCollection().findOne(filter);
}

// Each order has one payment record, which retries reuse.
export function ensurePaymentInDB(orderId, data) {
  const now = new Date();
  return paymentCollection().findOneAndUpdate(
    { orderId },
    {
      $setOnInsert: {
        ...data,
        status: "pending",
        attempt: 0,
        createdAt: now,
        updatedAt: now,
      },
    },
    { upsert: true, returnDocument: "after" }
  );
}

// Claims the next attempt, so that two clicks cannot open two checkouts.
// Returns null if another request claimed it first.
export function startPaymentAttemptInDB({ _id, attempt }, data) {
  return paymentCollection().findOneAndUpdate(
    { _id, attempt, status: { $in: ["pending", "failed"] } },
    {
      $set: { ...data, status: "pending", updatedAt: new Date() },
      $inc: { attempt: 1 },
    },
    { returnDocument: "after" }
  );
}

// Updates only a payment that still matches the filter; returns null otherwise.
export function updatePaymentInDB(filter, data) {
  return paymentCollection().findOneAndUpdate(
    filter,
    { $set: { ...data, updatedAt: new Date() } },
    { returnDocument: "after" }
  );
}

export async function findPaymentsInDB(filter, { skip, limit }) {
  const [payments, total] = await Promise.all([
    paymentCollection()
      .aggregate([
        { $match: filter },
        { $sort: { createdAt: -1, _id: -1 } },
        { $skip: skip },
        { $limit: limit },
        ...JOIN_PEOPLE,
      ])
      .toArray(),
    paymentCollection().countDocuments(filter),
  ]);
  return { payments, total };
}
