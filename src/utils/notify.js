import { createNotificationInDB } from "../module/notification/model.js";

// A failed notification is logged but never fails the action that caused it.
export async function notify(userId, { title, message, link }) {
  try {
    await createNotificationInDB({ userId, title, message, link });
  } catch (error) {
    console.error("Could not create notification:", error.message);
  }
}
