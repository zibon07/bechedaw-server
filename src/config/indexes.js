// Unique indexes are the last line of defence against duplicate accounts,
// payments and reviews when two requests arrive at the same moment.
const INDEXES = {
  users: [
    { key: { email: 1 }, unique: true },
    { key: { role: 1, sellerStatus: 1 } },
  ],
  categories: [
    {
      key: { name: 1 },
      unique: true,
      collation: { locale: "en", strength: 2 },
    },
  ],
  listings: [
    { key: { status: 1, createdAt: -1 } },
    { key: { status: 1, price: 1 } },
    { key: { status: 1, views: -1 } },
    { key: { categoryId: 1, status: 1 } },
    { key: { sellerId: 1, createdAt: -1 } },
  ],
  orders: [
    { key: { buyerId: 1, createdAt: -1 } },
    { key: { sellerId: 1, createdAt: -1 } },
    { key: { listingId: 1, status: 1 } },
  ],
  payments: [
    { key: { transactionId: 1 }, unique: true },
    // Retrying a payment reuses the order's record instead of adding another.
    { key: { orderId: 1 }, unique: true },
    {
      key: { sessionId: 1 },
      unique: true,
      partialFilterExpression: { sessionId: { $type: "string" } },
    },
  ],
  reviews: [
    { key: { orderId: 1 }, unique: true },
    { key: { sellerId: 1, createdAt: -1 } },
    { key: { reviewerId: 1, createdAt: -1 } },
  ],
  sellerApplications: [
    { key: { status: 1, createdAt: -1 } },
    {
      key: { userId: 1 },
      unique: true,
      partialFilterExpression: { status: "pending" },
      name: "one_pending_application_per_user",
    },
  ],
  notifications: [{ key: { userId: 1, createdAt: -1 } }],
};

export async function createIndexes(db) {
  await Promise.all(
    Object.entries(INDEXES).map(([collection, indexes]) =>
      db.collection(collection).createIndexes(indexes)
    )
  );
}
