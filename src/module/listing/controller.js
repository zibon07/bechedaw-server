import { AppError } from "../../utils/AppError.js";
import { notify, notifyMany } from "../../utils/notify.js";
import {
  escapeRegex,
  getPagination,
  paginationMeta,
  queryNumber,
  queryString,
} from "../../utils/query.js";
import { toObjectId, validateBody } from "../../utils/validate.js";
import { getCategoryByIdFromDB } from "../category/model.js";
import { findUserIdsWhoSavedInDB } from "../wishlist/model.js";
import {
  addListingViewInDB,
  createListingInDB,
  editListingInDB,
  findListingsInDB,
  findPublicListingsInDB,
  getListingFromDB,
  getPublicListingFromDB,
  takeLastApprovedPriceInDB,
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

// _id breaks ties so pages never repeat or skip a listing.
const SORTS = {
  newest: { createdAt: -1, _id: -1 },
  "price-asc": { price: 1, _id: -1 },
  "price-desc": { price: -1, _id: -1 },
  popular: { views: -1, _id: -1 },
};

export function getSort(query) {
  return Object.hasOwn(SORTS, query.sort) ? SORTS[query.sort] : SORTS.newest;
}

export function buildListingFilter(query) {
  const filter = {};

  // Every word must appear in the title or the description, in any order.
  const words = queryString(query.search).split(/\s+/).filter(Boolean).slice(0, 8);
  if (words.length) {
    filter.$and = words.map((word) => {
      const pattern = { $regex: escapeRegex(word), $options: "i" };
      return { $or: [{ title: pattern }, { description: pattern }] };
    });
  }

  const category = queryString(query.category);
  if (category) filter.categoryId = toObjectId(category, "category");

  const minPrice = queryNumber(query.minPrice);
  const maxPrice = queryNumber(query.maxPrice);
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.price = {
      ...(minPrice !== undefined && { $gte: minPrice }),
      ...(maxPrice !== undefined && { $lte: maxPrice }),
    };
  }

  const conditions = queryString(query.condition)
    .split(",")
    .filter((condition) => CONDITIONS.includes(condition));
  if (conditions.length) filter.condition = { $in: conditions };

  const location = queryString(query.location);
  if (location) filter.location = { $regex: escapeRegex(location), $options: "i" };

  return filter;
}

export async function getListings(req, res) {
  const pagination = getPagination(req.query, { defaultLimit: 12, maxLimit: 48 });
  const filter = buildListingFilter(req.query);
  if (req.query.featured === "true") filter.isFeatured = true;

  const { listings, total } = await findPublicListingsInDB(filter, {
    ...pagination,
    sort: getSort(req.query),
  });
  res.json({ success: true, data: listings, meta: paginationMeta(pagination, total) });
}

export async function getListingById(req, res) {
  const listing = await getPublicListingFromDB(toObjectId(req.params.id, "listing ID"));
  if (!listing) throw new AppError(404, "This listing is no longer available");
  res.json({ success: true, data: listing });
}

export async function addListingView(req, res) {
  await addListingViewInDB(toObjectId(req.params.id, "listing ID"));
  res.status(204).end();
}

async function assertActiveCategory(categoryId) {
  const category = await getCategoryByIdFromDB(categoryId);
  if (!category?.isActive) throw new AppError(400, "Please choose a valid category");
}

// Admin: every listing, whatever its status.
export async function getAllListings(req, res) {
  const pagination = getPagination(req.query);
  const filter = buildListingFilter(req.query);
  if (LISTING_STATUSES.includes(req.query.status)) filter.status = req.query.status;
  if (queryString(req.query.sellerId)) {
    filter.sellerId = toObjectId(req.query.sellerId, "seller ID");
  }

  const { listings, total } = await findListingsInDB(filter, {
    ...pagination,
    sort: getSort(req.query),
  });
  res.json({ success: true, data: listings, meta: paginationMeta(pagination, total) });
}

// Explains why a conditional update matched nothing.
async function throwListingConflict(_id, message) {
  if (await getListingFromDB({ _id })) throw new AppError(409, message);
  throw new AppError(404, "Listing not found");
}

const taka = new Intl.NumberFormat("en-IN");

// Tells everyone who saved the item. A failure is logged, because the approval
// itself has already succeeded.
async function announcePriceDrop({ _id, title, price, sellerId, isHidden }) {
  try {
    const oldPrice = await takeLastApprovedPriceInDB(_id);
    if (isHidden || oldPrice === null || price >= oldPrice) return;

    const userIds = await findUserIdsWhoSavedInDB(_id, sellerId);
    await notifyMany(userIds, {
      title: "Price drop on a saved item",
      message: `"${title}" is now ৳${taka.format(price)}, down from ৳${taka.format(oldPrice)}.`,
      link: `/listings/${_id}`,
    });
  } catch (error) {
    console.error("Could not announce a price drop:", error.message);
  }
}

export async function reviewListing(req, res) {
  const _id = toObjectId(req.params.id, "listing ID");
  const { status, reason } = validateBody(req.body, {
    status: { type: "enum", label: "Status", values: ["approved", "rejected"] },
    reason: { type: "string", label: "Reason", max: 300, optional: true },
  });

  const listing = await updateListingInDB(
    { _id, status: { $in: ["pending", "approved", "rejected"], $ne: status } },
    {
      status,
      rejectionReason: status === "rejected" ? reason || null : null,
      ...(status === "rejected" && { isFeatured: false }),
    }
  );
  if (!listing) await throwListingConflict(_id, `This listing is already ${status} or sold`);
  await notify(listing.sellerId, {
    title: `Listing ${status}`,
    message:
      status === "approved"
        ? `"${listing.title}" is now live on the marketplace.`
        : `"${listing.title}" was not approved.${reason ? ` Reason: ${reason}` : ""}`,
    link: "/dashboard/seller/listings",
  });
  if (status === "approved") await announcePriceDrop(listing);
  res.json({ success: true, message: `Listing ${status}`, data: listing });
}

export async function setFeatured(req, res) {
  const _id = toObjectId(req.params.id, "listing ID");
  const { isFeatured } = validateBody(req.body, {
    isFeatured: { type: "boolean", label: "Featured status" },
  });
  const listing = await updateListingInDB({ _id, status: "approved" }, { isFeatured });
  if (!listing) await throwListingConflict(_id, "Only approved listings can be featured");
  res.json({
    success: true,
    message: isFeatured ? "Listing featured" : "Listing removed from featured",
    data: listing,
  });
}

export async function removeListing(req, res) {
  const listing = await updateListingInDB(
    { _id: toObjectId(req.params.id, "listing ID") },
    { isDeleted: true, isFeatured: false }
  );
  if (!listing) throw new AppError(404, "Listing not found");
  res.json({ success: true, message: "Listing removed" });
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
  const listing = await editListingInDB(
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
