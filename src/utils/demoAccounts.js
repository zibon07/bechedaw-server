import { getUserByIdFromDB } from "../module/user/model.js";
import { AppError } from "./AppError.js";

// The logins of these accounts are public, so visitors can try every role. One
// visitor must not be able to break them for the next.
const DEMO_EMAILS = ["admin@bechedaw.test", "seller@bechedaw.test", "buyer@bechedaw.test"];

export async function assertNotDemoAccount(userId) {
  const user = await getUserByIdFromDB(userId);
  if (DEMO_EMAILS.includes(user?.email)) {
    throw new AppError(403, "Demo accounts are protected. Please try this on another account.");
  }
}
