import { getDB } from "../../config/db.js";

// Removed reviews are kept but hidden, so the order cannot be reviewed again.
const NOT_DELETED = { isDeleted: { $ne: true } };

function reviewCollection() {
  return getDB().collection("reviews");
}

function join(from, localField, as, fields) {
  return [
    {
      $lookup: {
        from,
        localField,
        foreignField: "_id",
        pipeline: [{ $project: fields }],
        as,
      },
    },
    { $set: { [as]: { $first: `$${as}` } } },
  ];
}

const JOIN_DETAILS = [
  ...join("users", "reviewerId", "reviewer", { name: 1, profileImage: 1 }),
  ...join("users", "sellerId", "seller", { name: 1, businessName: 1 }),
  ...join("listings", "listingId", "listing", { title: 1, images: 1 }),
];

export async function createReviewInDB(data) {
  const review = { ...data, isDeleted: false, createdAt: new Date() };
  const { insertedId } = await reviewCollection().insertOne(review);
  return { ...review, _id: insertedId };
}

export async function findReviewsInDB(filter, { skip, limit }) {
  const match = { ...filter, ...NOT_DELETED };
  const [reviews, total] = await Promise.all([
    reviewCollection()
      .aggregate([
        { $match: match },
        { $sort: { createdAt: -1, _id: -1 } },
        { $skip: skip },
        { $limit: limit },
        ...JOIN_DETAILS,
      ])
      .toArray(),
    reviewCollection().countDocuments(match),
  ]);
  return { reviews, total };
}

export async function getSellerRatingFromDB(sellerId) {
  const [rating] = await reviewCollection()
    .aggregate([
      { $match: { sellerId, ...NOT_DELETED } },
      { $group: { _id: null, average: { $avg: "$rating" }, count: { $sum: 1 } } },
      { $project: { _id: 0, average: { $round: ["$average", 1] }, count: 1 } },
    ])
    .toArray();
  return rating ?? { average: 0, count: 0 };
}

export function removeReviewInDB(_id) {
  return reviewCollection().findOneAndUpdate(
    { _id, ...NOT_DELETED },
    { $set: { isDeleted: true } }
  );
}
