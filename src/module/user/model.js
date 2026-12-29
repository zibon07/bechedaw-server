import { getDB } from "../../config/db.js";

function userCollection() {
  return getDB().collection("users");
}

export function getUserByIdFromDB(_id) {
  return userCollection().findOne({ _id });
}
