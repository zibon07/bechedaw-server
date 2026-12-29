import { AppError } from "../../utils/AppError.js";
import { getPagination, paginationMeta } from "../../utils/query.js";
import { toObjectId, validateBody } from "../../utils/validate.js";
import { getCategoryByIdFromDB } from "../category/model.js";
import {
  createListingInDB,
  findListingsInDB,
  getListingFromDB,
  updateListingInDB,
} from "./model.js";

export const CONDITIONS = ["new", "like-new", "used", "refurbished"];
export const LISTING_STATUSES = ["pending", "approved", "rejected", "sold"];

const LISTING_SCHEMA = {
  title: { type: "string", label: "Title", min: 5, max: 100 },
  description: { type: "string", label: "Description", min: 20, max: 3000 },
  images: { type: "urls", label: "Images", min: 1, max: 6 },
  price: { type: "number", label: "Price", integer: true, min: 100, max: 900000 },
  categoryId: { type: "objectId", label: "Category" },
  condition: { type: "enum", label: "Condition", values: CONDITIONS },
  location: { type: "string", label: "Location", min: 2, max: 80 },
};

async function assertActiveCategory(categoryId) {
  const category = await getCategoryByIdFromDB(categoryId);
  if (!category?.isActive) throw new AppError(400, "Please choose a valid category");
}

export async function createListing(req, res) {
  const data = validateBody(req.body, LISTING_SCHEMA);
  await assertActiveCategory(data.categoryId);

  const listing = await createListingInDB({
    ...data,
    sellerId: req.user._id,
    status: "pending",
    isFeatured: false,
    views: 0,
  });
  res.status(201).json({
    success: true,
    message: "Listing submitted for admin approval",
    data: listing,
  });
}

export async function getMyListings(req, res) {
  const pagination = getPagination(req.query);
  const filter = { sellerId: req.user._id };
  if (LISTING_STATUSES.includes(req.query.status)) filter.status = req.query.status;

  const { listings, total } = await findListingsInDB(filter, {
    ...pagination,
    sort: { createdAt: -1, _id: -1 },
  });
  res.json({ success: true, data: listings, meta: paginationMeta(pagination, total) });
}

// Another seller's listing is reported as "not found" so IDs reveal nothing.
export async function getMyListingById(req, res) {
  const listing = await getListingFromDB({
    _id: toObjectId(req.params.id, "listing ID"),
    sellerId: req.user._id,
  });
  if (!listing) throw new AppError(404, "Listing not found");
  res.json({ success: true, data: listing });
}

export async function updateMyListing(req, res) {
  const owned = {
    _id: toObjectId(req.params.id, "listing ID"),
    sellerId: req.user._id,
  };
  const data = validateBody(req.body, LISTING_SCHEMA, { partial: true });
  if (data.categoryId) await assertActiveCategory(data.categoryId);

  // Edits go back to review; otherwise approved content could be swapped out.
  const listing = await updateListingInDB(
    { ...owned, status: { $ne: "sold" } },
    { ...data, status: "pending", isFeatured: false }
  );
  if (!listing) {
    if (await getListingFromDB(owned)) {
      throw new AppError(409, "This item has been sold and can no longer be edited");
    }
    throw new AppError(404, "Listing not found");
  }
  res.json({
    success: true,
    message: "Listing updated and sent for admin approval",
    data: listing,
  });
}

export async function deleteMyListing(req, res) {
  const listing = await updateListingInDB(
    { _id: toObjectId(req.params.id, "listing ID"), sellerId: req.user._id },
    { isDeleted: true, isFeatured: false }
  );
  if (!listing) throw new AppError(404, "Listing not found");
  res.json({ success: true, message: "Listing deleted" });
}
