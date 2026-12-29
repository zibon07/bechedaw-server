import { getDB } from "../../config/db.js";

const TIMEZONE = "Asia/Dhaka";
const NOT_DELETED = { isDeleted: { $ne: true } };
const IS_PAID = { $eq: ["$paymentStatus", "paid"] };

// Money and order counts only include orders that are paid and not refunded.
const SUM_REVENUE = { $sum: { $cond: [IS_PAID, "$amount", 0] } };
const SUM_PAID_ORDERS = { $sum: { $cond: [IS_PAID, 1, 0] } };

function aggregate(collection, pipeline) {
  return getDB().collection(collection).aggregate(pipeline).toArray();
}

// Turns [{ _id: "sold", count: 2 }] into { sold: 2 }.
async function countBy(collection, field, match = {}) {
  const groups = await aggregate(collection, [
    { $match: match },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  ]);
  return Object.fromEntries(
    groups.filter(({ _id }) => _id).map(({ _id, count }) => [_id, count])
  );
}

export function countListingsByStatusInDB(match = {}) {
  return countBy("listings", "status", { ...match, ...NOT_DELETED });
}

export function countOrdersByStatusInDB(match = {}) {
  return countBy("orders", "status", match);
}

export function countUsersByRoleInDB() {
  return countBy("users", "role");
}

export function countSellersByStatusInDB() {
  return countBy("users", "sellerStatus", { role: "seller" });
}

export function countApplicationsByStatusInDB() {
  return countBy("sellerApplications", "status");
}

export async function getOrderTotalsFromDB(match = {}) {
  const [totals] = await aggregate("orders", [
    { $match: match },
    {
      $group: {
        _id: null,
        orders: { $sum: 1 },
        paidOrders: SUM_PAID_ORDERS,
        revenue: SUM_REVENUE,
      },
    },
    { $project: { _id: 0 } },
  ]);
  return totals ?? { orders: 0, paidOrders: 0, revenue: 0 };
}

function groupByMonth(dateField, values) {
  return [
    {
      $group: {
        _id: {
          $dateToString: { date: `$${dateField}`, format: "%Y-%m", timezone: TIMEZONE },
        },
        ...values,
      },
    },
    { $sort: { _id: 1 } },
  ];
}

export function getMonthlySalesFromDB(since, match = {}) {
  return aggregate("orders", [
    { $match: { ...match, paidAt: { $gte: since } } },
    ...groupByMonth("paidAt", { orders: SUM_PAID_ORDERS, revenue: SUM_REVENUE }),
  ]);
}

export function getMonthlyListingsFromDB(since) {
  return aggregate("listings", [
    { $match: { createdAt: { $gte: since } } },
    ...groupByMonth("createdAt", { listings: { $sum: 1 } }),
  ]);
}

export function getMonthlyApplicationsFromDB(since) {
  const countStatus = (status) => ({
    $sum: { $cond: [{ $eq: ["$status", status] }, 1, 0] },
  });
  return aggregate("sellerApplications", [
    { $match: { reviewedAt: { $gte: since } } },
    ...groupByMonth("reviewedAt", {
      approved: countStatus("approved"),
      rejected: countStatus("rejected"),
    }),
  ]);
}

export function getPopularCategoriesFromDB(limit) {
  return aggregate("listings", [
    { $match: { ...NOT_DELETED, status: { $in: ["approved", "sold"] } } },
    {
      $group: {
        _id: "$categoryId",
        listings: { $sum: 1 },
        sold: { $sum: { $cond: [{ $eq: ["$status", "sold"] }, 1, 0] } },
      },
    },
    {
      $lookup: {
        from: "categories",
        localField: "_id",
        foreignField: "_id",
        as: "category",
      },
    },
    { $unwind: "$category" },
    { $project: { name: "$category.name", listings: 1, sold: 1 } },
    { $sort: { listings: -1, name: 1 } },
    { $limit: limit },
  ]);
}

export function getTopSellersFromDB(limit) {
  return aggregate("orders", [
    { $match: { paymentStatus: "paid" } },
    { $group: { _id: "$sellerId", orders: { $sum: 1 }, revenue: { $sum: "$amount" } } },
    { $sort: { revenue: -1, _id: 1 } },
    { $limit: limit },
    {
      $lookup: {
        from: "users",
        localField: "_id",
        foreignField: "_id",
        pipeline: [{ $project: { name: 1, businessName: 1, profileImage: 1 } }],
        as: "seller",
      },
    },
    {
      $lookup: {
        from: "listings",
        localField: "_id",
        foreignField: "sellerId",
        pipeline: [{ $match: NOT_DELETED }, { $count: "total" }],
        as: "listings",
      },
    },
    {
      $project: {
        orders: 1,
        revenue: 1,
        seller: { $first: "$seller" },
        listings: { $ifNull: [{ $first: "$listings.total" }, 0] },
      },
    },
  ]);
}
