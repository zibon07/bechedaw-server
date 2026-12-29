import { getDB } from "../../config/db.js";

// The wishlist is an array of listing IDs on the user document.
function userCollection() {
  return getDB().collection("users");
}

export function addToWishlistInDB(userId, listingId) {
  return userCollection().updateOne(
    { _id: userId },
    { $addToSet: { wishlist: listingId } }
  );
}

export function removeFromWishlistInDB(userId, listingId) {
  return userCollection().updateOne({ _id: userId }, { $pull: { wishlist: listingId } });
}
