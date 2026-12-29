import { getDB } from "../../config/db.js";

function orderCollection() {
  return getDB().collection("orders");
}

function joinPerson(localField, as, fields) {
  return [
    {
      $lookup: {
        from: "users",
        localField,
        foreignField: "_id",
        pipeline: [{ $project: fields }],
        as,
      },
    },
    { $set: { [as]: { $first: `$${as}` } } },
  ];
}

const JOIN_PEOPLE = [
  ...joinPerson("buyerId", "buyer", { name: 1, email: 1, phone: 1, profileImage: 1 }),
  ...joinPerson("sellerId", "seller", {
    name: 1,
    businessName: 1,
    email: 1,
    profileImage: 1,
  }),
];

const JOIN_REVIEW = [
  {
    $lookup: {
      from: "reviews",
      localField: "_id",
      foreignField: "orderId",
      pipeline: [{ $project: { rating: 1, comment: 1, createdAt: 1, isDeleted: 1 } }],
      as: "review",
    },
  },
  { $set: { review: { $first: "$review" } } },
];

const JOIN_PAYMENT = [
  {
    $lookup: {
      from: "payments",
      localField: "_id",
      foreignField: "orderId",
      pipeline: [{ $project: { transactionId: 1, method: 1, status: 1 } }],
      as: "payment",
    },
  },
  { $set: { payment: { $first: "$payment" } } },
];

export async function createOrderInDB(data) {
  const now = new Date();
  const order = {
    ...data,
    history: [{ status: data.status, at: now }],
    createdAt: now,
    updatedAt: now,
  };
  const { insertedId } = await orderCollection().insertOne(order);
  return { ...order, _id: insertedId };
}

export function getOrderFromDB(filter) {
  return orderCollection().findOne(filter);
}

export async function getOrderDetailsFromDB(_id) {
  const [order] = await orderCollection()
    .aggregate([{ $match: { _id } }, ...JOIN_PEOPLE, ...JOIN_REVIEW, ...JOIN_PAYMENT])
    .toArray();
  return order ?? null;
}

export async function findOrdersInDB(filter, { skip, limit }) {
  const [orders, total] = await Promise.all([
    orderCollection()
      .aggregate([
        { $match: filter },
        { $sort: { createdAt: -1, _id: -1 } },
        { $skip: skip },
        { $limit: limit },
        ...JOIN_PEOPLE,
        ...JOIN_REVIEW,
      ])
      .toArray(),
    orderCollection().countDocuments(filter),
  ]);
  return { orders, total };
}

// Updates only an order that still matches the filter; returns null otherwise.
// A new status is also added to the history shown on the order timeline.
export function updateOrderInDB(filter, data) {
  const now = new Date();
  return orderCollection().findOneAndUpdate(
    filter,
    {
      $set: { ...data, updatedAt: now },
      ...(data.status && { $push: { history: { status: data.status, at: now } } }),
    },
    { returnDocument: "after" }
  );
}
