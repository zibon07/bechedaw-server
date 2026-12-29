// Adds test accounts, categories and sample listings. Safe to run repeatedly:
// existing records are kept as they are.
// The client must be running, because accounts go through its normal sign-up.
import "dotenv/config";
import { getClientUrl } from "../src/config/clientUrl.js";
import { closeDB, connectDB } from "../src/config/db.js";
import { ACCOUNTS, CATEGORIES, LISTINGS } from "./seedData.js";

const password = process.env.SEED_PASSWORD;

async function ensureAccount(users, { email, name, ...profile }, access) {
  if (!(await users.findOne({ email }))) {
    const clientUrl = getClientUrl();
    const response = await fetch(`${clientUrl}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: clientUrl },
      body: JSON.stringify({ name, email, password }),
    });
    if (!response.ok) {
      const { message } = await response.json().catch(() => ({}));
      throw new Error(`Could not create ${email}: ${message || response.status}`);
    }
    await users.updateOne({ email }, { $set: { ...profile, ...access } });
    console.log(`Created ${email}`);
  }
  return users.findOne({ email });
}

async function seed() {
  if (!password) throw new Error("SEED_PASSWORD is not configured");

  const db = await connectDB();
  const users = db.collection("users");

  await ensureAccount(users, ACCOUNTS.admin, { role: "admin" });
  await ensureAccount(users, ACCOUNTS.buyer, {});
  const seller = await ensureAccount(users, ACCOUNTS.seller, {
    role: "seller",
    sellerStatus: "approved",
  });

  const categories = db.collection("categories");
  const categoryIds = {};
  for (const { name, ...details } of CATEGORIES) {
    const category = await categories.findOneAndUpdate(
      { name },
      { $setOnInsert: { ...details, isActive: true, createdAt: new Date() } },
      { upsert: true, returnDocument: "after" }
    );
    categoryIds[name] = category._id;
  }

  const listings = db.collection("listings");
  let added = 0;
  for (const [index, { category, title, ...details }] of LISTINGS.entries()) {
    const createdAt = new Date(Date.now() - index * 60 * 60 * 1000);
    const { upsertedCount } = await listings.updateOne(
      { title, sellerId: seller._id },
      {
        $setOnInsert: {
          status: "approved",
          isFeatured: false,
          ...details,
          categoryId: categoryIds[category],
          isDeleted: false,
          views: 0,
          createdAt,
          updatedAt: createdAt,
        },
      },
      { upsert: true }
    );
    added += upsertedCount;
  }
  console.log(`Categories: ${CATEGORIES.length}. New listings: ${added}.`);
}

try {
  await seed();
} catch (error) {
  console.error("Seeding failed:", error.message);
  process.exitCode = 1;
} finally {
  await closeDB();
}
