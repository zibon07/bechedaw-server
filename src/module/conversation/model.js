import { getDB } from "../../config/db.js";

// One conversation per buyer and listing. Messages are stored separately, and
// the conversation keeps the last one plus an unread count for each side.
function conversationCollection() {
  return getDB().collection("conversations");
}

function messageCollection() {
  return getDB().collection("messages");
}

const UNREAD_FIELDS = { buyer: "unreadByBuyer", seller: "unreadBySeller" };

const JOIN_DETAILS = [
  {
    $lookup: {
      from: "listings",
      localField: "listingId",
      foreignField: "_id",
      pipeline: [
        {
          $project: {
            title: 1,
            price: 1,
            image: { $first: "$images" },
            isAvailable: {
              $and: [
                { $eq: ["$status", "approved"] },
                { $ne: ["$isDeleted", true] },
                { $ne: ["$isHidden", true] },
              ],
            },
          },
        },
      ],
      as: "listing",
    },
  },
  // Contact details stay private; both sides only see a name and a picture.
  ...["buyer", "seller"].map((side) => ({
    $lookup: {
      from: "users",
      localField: `${side}Id`,
      foreignField: "_id",
      pipeline: [
        { $project: { name: 1, businessName: 1, profileImage: 1, isBanned: 1 } },
      ],
      as: side,
    },
  })),
  {
    $set: {
      listing: { $first: "$listing" },
      buyer: { $first: "$buyer" },
      seller: { $first: "$seller" },
    },
  },
];

function isParticipant(userId) {
  return { $or: [{ buyerId: userId }, { sellerId: userId }] };
}

export function openConversationInDB({ listingId, buyerId, sellerId }) {
  return conversationCollection().findOneAndUpdate(
    { listingId, buyerId },
    {
      $setOnInsert: {
        sellerId,
        unreadByBuyer: 0,
        unreadBySeller: 0,
        createdAt: new Date(),
      },
    },
    { upsert: true, returnDocument: "after" }
  );
}

export async function findConversationsInDB(userId, { skip, limit }) {
  // A conversation appears once its first message has been sent.
  const match = { ...isParticipant(userId), lastMessageAt: { $exists: true } };
  const [conversations, total, unread] = await Promise.all([
    conversationCollection()
      .aggregate([
        { $match: match },
        { $sort: { lastMessageAt: -1, _id: -1 } },
        { $skip: skip },
        { $limit: limit },
        ...JOIN_DETAILS,
      ])
      .toArray(),
    conversationCollection().countDocuments(match),
    conversationCollection().countDocuments({
      $or: [
        { buyerId: userId, unreadByBuyer: { $gt: 0 } },
        { sellerId: userId, unreadBySeller: { $gt: 0 } },
      ],
    }),
  ]);
  return { conversations, total, unread };
}

export async function getConversationFromDB(_id, userId) {
  const [conversation] = await conversationCollection()
    .aggregate([{ $match: { _id, ...isParticipant(userId) } }, ...JOIN_DETAILS])
    .toArray();
  return conversation ?? null;
}

export async function findMessagesInDB(conversationId, { skip, limit }) {
  const [messages, total] = await Promise.all([
    messageCollection()
      .find({ conversationId })
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
    messageCollection().countDocuments({ conversationId }),
  ]);
  return { messages: messages.reverse(), total };
}

export async function addMessageInDB({ conversationId, senderId, text, recipientSide }) {
  const message = { conversationId, senderId, text, createdAt: new Date() };
  const { insertedId } = await messageCollection().insertOne(message);
  await conversationCollection().updateOne(
    { _id: conversationId },
    {
      $set: {
        lastMessage: { text: text.slice(0, 120), senderId },
        lastMessageAt: message.createdAt,
      },
      $inc: { [UNREAD_FIELDS[recipientSide]]: 1 },
    }
  );
  return { ...message, _id: insertedId };
}

export function markConversationReadInDB(_id, side) {
  return conversationCollection().updateOne(
    { _id },
    { $set: { [UNREAD_FIELDS[side]]: 0 } }
  );
}
