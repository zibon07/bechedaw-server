import { AppError } from "../../utils/AppError.js";
import { assertNotDemoAccount } from "../../utils/demoAccounts.js";
import { notify } from "../../utils/notify.js";
import { getPagination, paginationMeta } from "../../utils/query.js";
import { toObjectId, validateBody } from "../../utils/validate.js";
import { setSellerListingsHiddenInDB } from "../listing/model.js";
import { getUserByIdFromDB, updateUserInDB } from "../user/model.js";
import {
  createApplicationInDB,
  decideApplicationInDB,
  findApplicationsInDB,
  getApplicationByIdFromDB,
  getLatestApplicationFromDB,
  reopenApplicationInDB,
} from "./model.js";

const APPLICATION_SCHEMA = {
  businessName: { type: "string", label: "Business name", min: 2, max: 80 },
  businessDescription: {
    type: "string",
    label: "Business description",
    min: 10,
    max: 1000,
  },
  nidOrDocument: { type: "url", label: "NID or document" },
};

const DECISION_SCHEMA = {
  status: { type: "enum", label: "Status", values: ["approved", "rejected"] },
  reason: { type: "string", label: "Reason", max: 300, optional: true },
};

function notifyDecision(userId, status, reason) {
  return notify(
    userId,
    status === "approved"
      ? {
          title: "You are now an approved seller",
          message: "You can start creating listings from your seller dashboard.",
          link: "/dashboard/seller",
        }
      : {
          title: "Your seller request was not approved",
          message: reason ? `Reason: ${reason}` : "You can update your details and apply again.",
          link: "/dashboard",
        }
  );
}

export async function createApplication(req, res) {
  const { _id: userId, role, sellerStatus } = req.user;
  if (role === "seller" && sellerStatus === "approved") {
    throw new AppError(409, "You are already an approved seller");
  }

  const data = validateBody(req.body, APPLICATION_SCHEMA);
  const application = await createApplicationInDB({ userId, ...data }).catch((error) => {
    // A unique index allows one pending application per user.
    if (error.code === 11000) {
      throw new AppError(409, "You already have an application waiting for review");
    }
    throw error;
  });

  // Someone who signed up as a seller goes back to pending when re-applying.
  if (role === "seller") await updateUserInDB(userId, { sellerStatus: "pending" });

  res.status(201).json({
    success: true,
    message: "Application submitted. An admin will review it soon.",
    data: application,
  });
}

export async function getMyApplication(req, res) {
  res.json({ success: true, data: await getLatestApplicationFromDB(req.user._id) });
}

export async function getApplications(req, res) {
  const pagination = getPagination(req.query);
  const filter = ["pending", "approved", "rejected"].includes(req.query.status)
    ? { status: req.query.status }
    : {};
  const { applications, total } = await findApplicationsInDB(filter, pagination);
  res.json({
    success: true,
    data: applications,
    meta: paginationMeta(pagination, total),
  });
}

async function applyDecision(application) {
  const { userId, status, businessName, businessDescription } = application;

  if (status === "approved") {
    const user = await updateUserInDB(userId, {
      role: "seller",
      sellerStatus: "approved",
      businessName,
      businessDescription,
    });
    if (user) await setSellerListingsHiddenInDB(userId, user.isBanned === true);
    return;
  }
  // A rejected buyer simply stays a buyer.
  await updateUserInDB(userId, { sellerStatus: "rejected" }, { role: "seller" });
}

export async function decideApplication(req, res) {
  const _id = toObjectId(req.params.id, "application ID");
  const { status, reason } = validateBody(req.body, DECISION_SCHEMA);
  if (status === "approved") {
    const { userId } = (await getApplicationByIdFromDB(_id)) ?? {};
    await assertNotDemoAccount(userId);
  }

  const application = await decideApplicationInDB(
    { _id },
    { status, reason, reviewedBy: req.user._id }
  );
  if (!application) {
    if (await getApplicationByIdFromDB(_id)) {
      throw new AppError(409, "This application has already been reviewed");
    }
    throw new AppError(404, "Application not found");
  }

  try {
    await applyDecision(application);
  } catch (error) {
    // Let the admin try again instead of leaving a half-finished approval.
    await reopenApplicationInDB(_id);
    throw error;
  }
  await notifyDecision(application.userId, status, reason);
  res.json({ success: true, message: `Application ${status}`, data: application });
}

// For sellers without a written application, and to suspend or reinstate sellers.
export async function setSellerStatus(req, res) {
  const userId = toObjectId(req.params.userId, "user ID");
  const { status, reason } = validateBody(req.body, DECISION_SCHEMA);
  if (status !== "approved") await assertNotDemoAccount(userId);

  const user = await updateUserInDB(userId, { sellerStatus: status }, { role: "seller" });
  if (!user) {
    if (await getUserByIdFromDB(userId)) {
      throw new AppError(409, "This user is not a seller");
    }
    throw new AppError(404, "User not found");
  }
  await Promise.all([
    decideApplicationInDB({ userId }, { status, reason, reviewedBy: req.user._id }),
    setSellerListingsHiddenInDB(userId, status !== "approved" || user.isBanned === true),
  ]);
  await notifyDecision(userId, status, reason);
  res.json({
    success: true,
    message: status === "approved" ? "Seller approved" : "Seller access removed",
    data: user,
  });
}
