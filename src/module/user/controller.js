import { AppError } from "../../utils/AppError.js";
import { assertNotDemoAccount } from "../../utils/demoAccounts.js";
import { notify } from "../../utils/notify.js";
import {
  escapeRegex,
  getPagination,
  paginationMeta,
  queryString,
} from "../../utils/query.js";
import { toObjectId, validateBody } from "../../utils/validate.js";
import { setSellerListingsHiddenInDB } from "../listing/model.js";
import { decideApplicationInDB } from "../sellerApplication/model.js";
import { findUsersInDB, getUserByIdFromDB, updateUserInDB } from "./model.js";

const PROFILE_SCHEMA = {
  name: { type: "string", label: "Name", min: 2, max: 60 },
  profileImage: { type: "url", label: "Profile image" },
  phone: {
    type: "string",
    label: "Phone number",
    max: 20,
    pattern: /^\+?[0-9][0-9\s-]{6,18}$/,
    patternMessage: "is not valid",
  },
  address: { type: "string", label: "Address", max: 200 },
};

const SELLER_PROFILE_SCHEMA = {
  ...PROFILE_SCHEMA,
  businessName: { type: "string", label: "Business name", min: 2, max: 80 },
  businessDescription: {
    type: "string",
    label: "Business description",
    min: 10,
    max: 1000,
  },
};

const ROLES = ["user", "seller", "admin"];
const SELLER_STATUSES = ["pending", "approved", "rejected"];

export function getMe(req, res) {
  res.json({ success: true, data: req.user });
}

export async function updateMe(req, res) {
  const schema = req.user.role === "seller" ? SELLER_PROFILE_SCHEMA : PROFILE_SCHEMA;
  const updates = validateBody(req.body, schema, { partial: true });
  const user = await updateUserInDB(req.user._id, updates);
  if (!user) throw new AppError(404, "User not found");
  res.json({ success: true, message: "Profile updated", data: user });
}

export async function getUsers(req, res) {
  const pagination = getPagination(req.query);
  const filter = {};

  const search = queryString(req.query.search);
  if (search) {
    const pattern = { $regex: escapeRegex(search), $options: "i" };
    filter.$or = [{ name: pattern }, { email: pattern }];
  }
  if (ROLES.includes(req.query.role)) filter.role = req.query.role;
  if (SELLER_STATUSES.includes(req.query.sellerStatus)) {
    filter.sellerStatus = req.query.sellerStatus;
  }

  const { users, total } = await findUsersInDB(filter, pagination);
  res.json({ success: true, data: users, meta: paginationMeta(pagination, total) });
}

export async function getUserById(req, res) {
  const user = await getUserByIdFromDB(toObjectId(req.params.id, "user ID"));
  if (!user) throw new AppError(404, "User not found");
  res.json({ success: true, data: user });
}

export async function setBanStatus(req, res) {
  const id = toObjectId(req.params.id, "user ID");
  const { isBanned } = validateBody(req.body, {
    isBanned: { type: "boolean", label: "Ban status" },
  });

  if (isBanned) await assertNotDemoAccount(id);

  // Admins cannot be banned, which also stops an admin locking themselves out.
  const user = await updateUserInDB(id, { isBanned }, { role: { $ne: "admin" } });
  if (!user) {
    if (await getUserByIdFromDB(id)) {
      throw new AppError(403, "Admin accounts cannot be banned");
    }
    throw new AppError(404, "User not found");
  }
  await setSellerListingsHiddenInDB(id, isBanned || user.sellerStatus !== "approved");
  res.json({
    success: true,
    message: isBanned ? "User banned" : "User unbanned",
    data: user,
  });
}

export async function promoteToSeller(req, res) {
  const id = toObjectId(req.params.id, "user ID");
  await assertNotDemoAccount(id);
  const user = await updateUserInDB(
    id,
    { role: "seller", sellerStatus: "approved" },
    { role: "user", isBanned: { $ne: true } }
  );
  if (!user) {
    if (await getUserByIdFromDB(id)) {
      throw new AppError(409, "Only active buyer accounts can be promoted");
    }
    throw new AppError(404, "User not found");
  }
  await decideApplicationInDB(
    { userId: id },
    { status: "approved", reviewedBy: req.user._id }
  );
  await notify(id, {
    title: "You are now an approved seller",
    message: "An admin upgraded your account. You can start creating listings.",
    link: "/dashboard/seller",
  });
  res.json({ success: true, message: "User promoted to seller", data: user });
}
