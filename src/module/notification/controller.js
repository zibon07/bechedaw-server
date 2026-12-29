import { AppError } from "../../utils/AppError.js";
import { getPagination, paginationMeta } from "../../utils/query.js";
import { toObjectId } from "../../utils/validate.js";
import { findNotificationsInDB, markNotificationsReadInDB } from "./model.js";

export async function getNotifications(req, res) {
  const pagination = getPagination(req.query);
  const { notifications, total, unread } = await findNotificationsInDB(
    req.user._id,
    pagination
  );
  res.json({
    success: true,
    data: notifications,
    meta: { ...paginationMeta(pagination, total), unread },
  });
}

export async function markAllAsRead(req, res) {
  await markNotificationsReadInDB({ userId: req.user._id, isRead: false });
  res.json({ success: true, message: "All notifications marked as read" });
}

export async function markAsRead(req, res) {
  const { matchedCount } = await markNotificationsReadInDB({
    _id: toObjectId(req.params.id, "notification ID"),
    userId: req.user._id,
  });
  if (!matchedCount) throw new AppError(404, "Notification not found");
  res.json({ success: true, message: "Notification marked as read" });
}
