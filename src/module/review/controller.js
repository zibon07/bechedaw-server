import { AppError } from "../../utils/AppError.js";
import { notify } from "../../utils/notify.js";
import {
  escapeRegex,
  getPagination,
  paginationMeta,
  queryNumber,
  queryString,
} from "../../utils/query.js";
import { toObjectId, validateBody } from "../../utils/validate.js";
import { getOrderFromDB } from "../order/model.js";
import { findUserIdsInDB } from "../user/model.js";
import {
  createReviewInDB,
  findReviewsInDB,
  getSellerRatingFromDB,
  removeReviewInDB,
} from "./model.js";

const REVIEW_SCHEMA = {
  orderId: { type: "objectId", label: "Order" },
  rating: { type: "number", label: "Rating", integer: true, min: 1, max: 5 },
  comment: { type: "string", label: "Comment", min: 10, max: 500 },
};

// What visitors may see. The order behind a review stays private.
function toPublicReview({ _id, rating, comment, createdAt, reviewer, listing }) {
  return {
    _id,
    rating,
    comment,
    createdAt,
    reviewer: { name: reviewer?.name, profileImage: reviewer?.profileImage },
    listing: { title: listing?.title },
  };
}

export async function createReview(req, res) {
  const { orderId, rating, comment } = validateBody(req.body, REVIEW_SCHEMA);
  const order = await getOrderFromDB({ _id: orderId, buyerId: req.user._id });
  if (!order) throw new AppError(404, "Order not found");
  if (order.status !== "delivered") {
    throw new AppError(409, "You can review an order after it has been delivered");
  }

  let review;
  try {
    review = await createReviewInDB({
      orderId,
      reviewerId: req.user._id,
      sellerId: order.sellerId,
      listingId: order.listingId,
      rating,
      comment,
    });
  } catch (error) {
    // The unique index on orderId allows one review per order.
    if (error.code === 11000) {
      throw new AppError(409, "You have already reviewed this order");
    }
    throw error;
  }

  await notify(order.sellerId, {
    title: "New review",
    message: `You received a ${rating}-star review for "${order.listing.title}".`,
    link: "/dashboard/seller",
  });
  res.status(201).json({ success: true, message: "Thank you for your review", data: review });
}

export async function getMyReviews(req, res) {
  const pagination = getPagination(req.query);
  const { reviews, total } = await findReviewsInDB(
    { reviewerId: req.user._id },
    pagination
  );
  res.json({ success: true, data: reviews, meta: paginationMeta(pagination, total) });
}

// Public: recent positive reviews for the homepage testimonials.
export async function getFeaturedReviews(req, res) {
  const pagination = getPagination(req.query, { defaultLimit: 6, maxLimit: 12 });
  const { reviews } = await findReviewsInDB({ rating: { $gte: 4 } }, pagination);
  res.json({ success: true, data: reviews.map(toPublicReview) });
}

export async function getSellerReviews(req, res) {
  const sellerId = toObjectId(req.params.sellerId, "seller ID");
  const pagination = getPagination(req.query, { defaultLimit: 5, maxLimit: 20 });
  const [{ reviews, total }, rating] = await Promise.all([
    findReviewsInDB({ sellerId }, pagination),
    getSellerRatingFromDB(sellerId),
  ]);
  res.json({
    success: true,
    data: reviews.map(toPublicReview),
    meta: { ...paginationMeta(pagination, total), rating },
  });
}

export async function getAllReviews(req, res) {
  const pagination = getPagination(req.query);
  const filter = {};

  const rating = queryNumber(req.query.rating);
  if (rating) filter.rating = rating;

  const search = queryString(req.query.search);
  if (search) {
    const userIds = await findUserIdsInDB(search);
    filter.$or = [
      { comment: { $regex: escapeRegex(search), $options: "i" } },
      { reviewerId: { $in: userIds } },
      { sellerId: { $in: userIds } },
    ];
  }

  const { reviews, total } = await findReviewsInDB(filter, pagination);
  res.json({ success: true, data: reviews, meta: paginationMeta(pagination, total) });
}

export async function removeReview(req, res) {
  const review = await removeReviewInDB(toObjectId(req.params.id, "review ID"));
  if (!review) throw new AppError(404, "Review not found");
  res.json({ success: true, message: "Review removed" });
}
