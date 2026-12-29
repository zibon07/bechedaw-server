import { getDB } from "../../config/db.js";
import { escapeRegex } from "../../utils/query.js";

// Accounts are created by BetterAuth in the client; passwords live in its
// separate "account" collection and never pass through this API.
function userCollection() {
  return getDB().collection("users");
}

export function getUserByIdFromDB(_id) {
  return userCollection().findOne({ _id });
}

export async function findUsersInDB(filter, { skip, limit }) {
  const [users, total] = await Promise.all([
    userCollection()
      .find(filter, { projection: { wishlist: 0 } })
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
    userCollection().countDocuments(filter),
  ]);
  return { users, total };
}

// Finds people by name or email, for searching their orders and payments.
export async function findUserIdsInDB(search) {
  const pattern = { $regex: escapeRegex(search), $options: "i" };
  const users = await userCollection()
    .find({ $or: [{ name: pattern }, { email: pattern }] }, { projection: { _id: 1 } })
    .limit(200)
    .toArray();
  return users.map((user) => user._id);
}

// "conditions" lets callers update only if the user is still in the expected
// state. Returns the updated user, or null if nothing matched.
export function updateUserInDB(_id, data, conditions = {}) {
  return userCollection().findOneAndUpdate(
    { ...conditions, _id },
    { $set: { ...data, updatedAt: new Date() } },
    { returnDocument: "after" }
  );
}
