import { getDB } from "../../config/db.js";

function categoryCollection() {
  return getDB().collection("categories");
}

// Counts only listings the public can currently buy.
export function getCategoriesFromDB(filter = {}) {
  return categoryCollection()
    .aggregate([
      { $match: filter },
      {
        $lookup: {
          from: "listings",
          localField: "_id",
          foreignField: "categoryId",
          pipeline: [
            { $match: { status: "approved", isDeleted: { $ne: true } } },
            { $count: "total" },
          ],
          as: "listingStats",
        },
      },
      {
        $addFields: {
          listingCount: { $ifNull: [{ $first: "$listingStats.total" }, 0] },
        },
      },
      { $project: { listingStats: 0 } },
      { $sort: { name: 1 } },
    ])
    .toArray();
}

export function getCategoryByIdFromDB(_id) {
  return categoryCollection().findOne({ _id });
}

export async function createCategoryInDB(data) {
  const category = { ...data, createdAt: new Date() };
  const { insertedId } = await categoryCollection().insertOne(category);
  return { ...category, _id: insertedId };
}

export function updateCategoryInDB(_id, data) {
  return categoryCollection().findOneAndUpdate(
    { _id },
    { $set: data },
    { returnDocument: "after" }
  );
}

export function deleteCategoryFromDB(_id) {
  return categoryCollection().deleteOne({ _id });
}
