import { getDB } from "../../config/db.js";

function notificationCollection() {
  return getDB().collection("notifications");
}

export function createNotificationInDB(data) {
  return notificationCollection().insertOne({
    ...data,
    isRead: false,
    createdAt: new Date(),
  });
}

export function createNotificationsInDB(userIds, data) {
  const createdAt = new Date();
  return notificationCollection().insertMany(
    userIds.map((userId) => ({ userId, ...data, isRead: false, createdAt }))
  );
}

// Renews the person's notification with this link, or adds it.
export function replaceNotificationInDB(userId, link, data) {
  return notificationCollection().updateOne(
    { userId, link },
    { $set: { ...data, isRead: false, createdAt: new Date() } },
    { upsert: true }
  );
}

export async function findNotificationsInDB(userId, { skip, limit }) {
  const [notifications, total, unread] = await Promise.all([
    notificationCollection()
      .find({ userId })
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
    notificationCollection().countDocuments({ userId }),
    notificationCollection().countDocuments({ userId, isRead: false }),
  ]);
  return { notifications, total, unread };
}

export function markNotificationsReadInDB(filter) {
  return notificationCollection().updateMany(filter, { $set: { isRead: true } });
}
