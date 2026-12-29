import { getDB } from "../../config/db.js";

// Listings are soft-deleted so orders and reviews keep a valid reference.
const NOT_DELETED = { isDeleted: { $ne: true } };

const JOIN_CATEGORY = [
  {
    $lookup: {
      from: "categories",
      localField: "categoryId",
      foreignField: "_id",
      pipeline: [{ $project: { name: 1 } }],
      as: "category",
    },
  },
  { $set: { category: { $first: "$category" } } },
];

function listingCollection() {
  return getDB().collection("listings");
}

// Includes sold and deleted listings, because past orders still refer to them.
export async function categoryHasListingsInDB(categoryId) {
  const listing = await listingCollection().findOne(
    { categoryId },
    { projection: { _id: 1 } }
  );
  return Boolean(listing);
}

export async function createListingInDB(data) {
  const now = new Date();
  const listing = { ...data, isDeleted: false, createdAt: now, updatedAt: now };
  const { insertedId } = await listingCollection().insertOne(listing);
  return { ...listing, _id: insertedId };
}

export async function findListingsInDB(filter, { skip, limit, sort }) {
  const match = { ...filter, ...NOT_DELETED };
  const [listings, total] = await Promise.all([
    listingCollection()
      .aggregate([
        { $match: match },
        { $sort: sort },
        { $skip: skip },
        { $limit: limit },
        ...JOIN_CATEGORY,
      ])
      .toArray(),
    listingCollection().countDocuments(match),
  ]);
  return { listings, total };
}

export function getListingFromDB(filter) {
  return listingCollection().findOne({ ...filter, ...NOT_DELETED });
}

// Updates only a listing that still matches the filter; returns null otherwise.
export function updateListingInDB(filter, data) {
  return listingCollection().findOneAndUpdate(
    { ...filter, ...NOT_DELETED },
    { $set: { ...data, updatedAt: new Date() } },
    { returnDocument: "after" }
  );
}
