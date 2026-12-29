import { findPublicListingsInDB } from "../listing/model.js";
import { findOrdersInDB } from "../order/model.js";
import { findReviewsInDB, getSellerRatingFromDB } from "../review/model.js";
import {
  countApplicationsByStatusInDB,
  countListingsByStatusInDB,
  countOrdersByStatusInDB,
  countSellersByStatusInDB,
  countUsersByRoleInDB,
  getMonthlyApplicationsFromDB,
  getMonthlyListingsFromDB,
  getMonthlySalesFromDB,
  getOrderTotalsFromDB,
  getPopularCategoriesFromDB,
  getTopSellersFromDB,
} from "./model.js";

const TREND_MONTHS = 6;
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

// The last six months as "2026-01" keys, oldest first, in Bangladesh time.
function getTrendPeriod() {
  const now = new Date(Date.now() + DHAKA_OFFSET_MS);
  const firstDay = (offset) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
  const months = Array.from({ length: TREND_MONTHS }, (_, index) =>
    firstDay(index - TREND_MONTHS + 1)
      .toISOString()
      .slice(0, 7)
  );
  const since = new Date(firstDay(1 - TREND_MONTHS).getTime() - DHAKA_OFFSET_MS);
  return { months, since };
}

const sumCounts = (counts) =>
  Object.values(counts).reduce((total, count) => total + count, 0);

// Months without activity are missing from the results, so zeros are filled in.
function fillMonths(months, emptyValues, ...results) {
  return months.map((month) => {
    const matches = results.map((rows) => rows.find((row) => row._id === month));
    const values = Object.assign({}, emptyValues, ...matches);
    delete values._id;
    return { month, ...values };
  });
}

export async function getUserOverview(req, res) {
  const buyerId = req.user._id;
  const [totals, wishlist, recentOrders, recentReviews] = await Promise.all([
    getOrderTotalsFromDB({ buyerId }),
    findPublicListingsInDB(
      { _id: { $in: req.user.wishlist ?? [] } },
      { skip: 0, limit: 1, sort: { _id: -1 } }
    ),
    findOrdersInDB({ buyerId }, { skip: 0, limit: 5 }),
    findReviewsInDB({ reviewerId: buyerId }, { skip: 0, limit: 3 }),
  ]);

  res.json({
    success: true,
    data: {
      totalOrders: totals.orders,
      totalSpent: totals.revenue,
      wishlistCount: wishlist.total,
      reviewCount: recentReviews.total,
      recentOrders: recentOrders.orders.map((order) => ({ ...order, seller: undefined })),
      recentReviews: recentReviews.reviews,
    },
  });
}

export async function getSellerOverview(req, res) {
  const sellerId = req.user._id;
  const { months, since } = getTrendPeriod();
  const received = { sellerId, paymentStatus: { $in: ["paid", "refunded"] } };

  const [listings, orders, totals, sales, recentOrders, rating] = await Promise.all([
    countListingsByStatusInDB({ sellerId }),
    countOrdersByStatusInDB(received),
    getOrderTotalsFromDB(received),
    getMonthlySalesFromDB(since, { sellerId }),
    findOrdersInDB(received, { skip: 0, limit: 5 }),
    getSellerRatingFromDB(sellerId),
  ]);

  res.json({
    success: true,
    data: {
      listings,
      totalListings: sumCounts(listings),
      orders,
      totalOrders: totals.orders,
      revenue: totals.revenue,
      pendingShipments: orders.confirmed ?? 0,
      rating,
      trend: fillMonths(months, { orders: 0, revenue: 0 }, sales),
      recentOrders: recentOrders.orders,
    },
  });
}

export async function getAdminOverview(_req, res) {
  const { months, since } = getTrendPeriod();
  const [
    users,
    sellers,
    listings,
    orders,
    totals,
    applications,
    sales,
    newListings,
    decisions,
    popularCategories,
    topSellers,
  ] = await Promise.all([
    countUsersByRoleInDB(),
    countSellersByStatusInDB(),
    countListingsByStatusInDB(),
    countOrdersByStatusInDB(),
    getOrderTotalsFromDB(),
    countApplicationsByStatusInDB(),
    getMonthlySalesFromDB(since),
    getMonthlyListingsFromDB(since),
    getMonthlyApplicationsFromDB(since),
    getPopularCategoriesFromDB(6),
    getTopSellersFromDB(5),
  ]);

  res.json({
    success: true,
    data: {
      users,
      totalUsers: sumCounts(users),
      sellers,
      listings,
      totalListings: sumCounts(listings),
      orders,
      applications,
      totalOrders: totals.orders,
      paidOrders: totals.paidOrders,
      revenue: totals.revenue,
      trend: fillMonths(
        months,
        { orders: 0, revenue: 0, listings: 0 },
        sales,
        newListings
      ),
      applicationTrend: fillMonths(months, { approved: 0, rejected: 0 }, decisions),
      popularCategories,
      topSellers,
    },
  });
}
