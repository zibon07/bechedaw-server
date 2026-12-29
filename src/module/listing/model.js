import { getDB } from "../../config/db.js";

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
