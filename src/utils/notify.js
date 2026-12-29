import {
  createNotificationInDB,
  createNotificationsInDB,
} from "../module/notification/model.js";

// A failed notification is logged but never fails the action that caused it.
export async function notify(userId, { title, message, link }) {
  try {
    await createNotificationInDB({ userId, title, message, link });
  } catch (error) {
    console.error("Could not create notification:", error.message);
  }
}

export async function notifyMany(userIds, { title, message, link }) {
  if (!userIds.length) return;
  try {
    await createNotificationsInDB(userIds, { title, message, link });
  } catch (error) {
    console.error("Could not create notifications:", error.message);
  }
}
