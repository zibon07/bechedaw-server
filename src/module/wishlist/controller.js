import { AppError } from "../../utils/AppError.js";
import { getPagination, paginationMeta } from "../../utils/query.js";
import { toObjectId } from "../../utils/validate.js";
import { findPublicListingsInDB, getPublicListingFromDB } from "../listing/model.js";
import { addToWishlistInDB, removeFromWishlistInDB } from "./model.js";

// Sold or removed listings drop out of the results on their own.
export async function getWishlist(req, res) {
  const pagination = getPagination(req.query, { defaultLimit: 12, maxLimit: 48 });
  const { listings, total } = await findPublicListingsInDB(
    { _id: { $in: req.user.wishlist ?? [] } },
    { ...pagination, sort: { createdAt: -1, _id: -1 } }
  );
  res.json({ success: true, data: listings, meta: paginationMeta(pagination, total) });
}

export function getWishlistIds(req, res) {
  res.json({ success: true, data: req.user.wishlist ?? [] });
}

export async function addToWishlist(req, res) {
  const listingId = toObjectId(req.params.listingId, "listing ID");
  if (!(await getPublicListingFromDB(listingId))) {
    throw new AppError(404, "This listing is no longer available");
  }
  await addToWishlistInDB(req.user._id, listingId);
  res.json({ success: true, message: "Saved to your wishlist" });
}

export async function removeFromWishlist(req, res) {
  await removeFromWishlistInDB(
    req.user._id,
    toObjectId(req.params.listingId, "listing ID")
  );
  res.json({ success: true, message: "Removed from your wishlist" });
}
