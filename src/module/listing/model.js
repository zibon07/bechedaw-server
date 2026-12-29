import { getDB } from "../../config/db.js";

// Listings are soft-deleted so orders and reviews keep a valid reference.
const NOT_DELETED = { isDeleted: { $ne: true } };

const JOIN_CATEGORY = [
  {
    $lookup: {
      from: "categories",
      localField: "categoryId",
      foreignField: "_id",
      pipeline: [{ $project: { name: 1 } }],
      as: "category",
    },
  },
  { $set: { category: { $first: "$category" } } },
];

// Only details that are safe to show publicly; never email, phone or address.
const JOIN_SELLER = [
  {
    $lookup: {
      from: "users",
      localField: "sellerId",
      foreignField: "_id",
      pipeline: [
        { $project: { name: 1, businessName: 1, profileImage: 1, createdAt: 1 } },
      ],
      as: "seller",
    },
  },
  { $set: { seller: { $first: "$seller" } } },
];

// What the public can see and buy. Listings are hidden while their seller is
// banned or suspended.
const PUBLIC = { ...NOT_DELETED, status: "approved", isHidden: { $ne: true } };

// Links to other people's orders stay on the server.
const HIDE_ORDER_IDS = { $unset: ["reservedOrderId", "soldOrderId"] };

const literal = ($literal) => ({ $literal });

function mapValues(object, change) {
  return Object.fromEntries(
    Object.entries(object).map(([key, value]) => [key, change(value)])
  );
}

function listingCollection() {
  return getDB().collection("listings");
}

// Includes sold and deleted listings, because past orders still refer to them.
export async function categoryHasListingsInDB(categoryId) {
  const listing = await listingCollection().findOne(
    { categoryId },
    { projection: { _id: 1 } }
  );
  return Boolean(listing);
}

export async function createListingInDB(data) {
  const now = new Date();
  const listing = { ...data, isDeleted: false, createdAt: now, updatedAt: now };
  const { insertedId } = await listingCollection().insertOne(listing);
  return { ...listing, _id: insertedId };
}

export async function findListingsInDB(filter, { skip, limit, sort }) {
  const match = { ...filter, ...NOT_DELETED };
  const [listings, total] = await Promise.all([
    listingCollection()
      .aggregate([
        { $match: match },
        { $sort: sort },
        { $skip: skip },
        { $limit: limit },
        ...JOIN_CATEGORY,
        ...JOIN_SELLER,
        HIDE_ORDER_IDS,
      ])
      .toArray(),
    listingCollection().countDocuments(match),
  ]);
  return { listings, total };
}

export function findPublicListingsInDB(filter, options) {
  return findListingsInDB({ ...filter, ...PUBLIC }, options);
}

export async function getPublicListingFromDB(_id) {
  const [listing] = await listingCollection()
    .aggregate([
      { $match: { _id, ...PUBLIC } },
      ...JOIN_CATEGORY,
      ...JOIN_SELLER,
      HIDE_ORDER_IDS,
    ])
    .toArray();
  return listing ?? null;
}

export function addListingViewInDB(_id) {
  return listingCollection().updateOne({ _id, ...PUBLIC }, { $inc: { views: 1 } });
}

export function setSellerListingsHiddenInDB(sellerId, isHidden) {
  return listingCollection().updateMany({ sellerId }, { $set: { isHidden } });
}

export function getListingFromDB(filter) {
  return listingCollection().findOne({ ...filter, ...NOT_DELETED });
}

// Updates only a listing that still matches the filter; returns null otherwise.
export function updateListingInDB(filter, data) {
  return listingCollection().findOneAndUpdate(
    { ...filter, ...NOT_DELETED },
    { $set: { ...data, updatedAt: new Date() } },
    { returnDocument: "after" }
  );
}

// A seller's edit. The price buyers last saw is kept until the new version is
// approved, so a price drop can be announced then.
export function editListingInDB(filter, data) {
  return listingCollection().findOneAndUpdate(
    { ...filter, ...NOT_DELETED },
    [
      {
        $set: {
          lastApprovedPrice: {
            $cond: [{ $eq: ["$status", "approved"] }, "$price", "$lastApprovedPrice"],
          },
        },
      },
      // $literal stops text such as "$100 phone" from being read as a field name.
      { $set: { ...mapValues(data, literal), updatedAt: "$$NOW" } },
    ],
    { returnDocument: "after" }
  );
}

// Returns the price before the last edit and forgets it, so that each approval
// announces a change only once.
export async function takeLastApprovedPriceInDB(_id) {
  const listing = await listingCollection().findOneAndUpdate(
    { _id, status: "approved", lastApprovedPrice: { $exists: true } },
    { $unset: { lastApprovedPrice: "" } },
    { returnDocument: "before" }
  );
  return listing?.lastApprovedPrice ?? null;
}

// Holds an item for one order while its buyer is on the payment page. Returns
// null if the item is unavailable or held for somebody else.
export function reserveListingInDB(_id, orderId, reservedUntil) {
  return listingCollection().findOneAndUpdate(
    {
      _id,
      ...PUBLIC,
      $or: [
        { reservedOrderId: orderId },
        { reservedUntil: { $exists: false } },
        { reservedUntil: { $lte: new Date() } },
      ],
    },
    { $set: { reservedOrderId: orderId, reservedUntil } },
    { returnDocument: "after" }
  );
}

export function releaseListingInDB(_id, orderId) {
  return listingCollection().updateOne(
    { _id, reservedOrderId: orderId },
    { $unset: { reservedOrderId: "", reservedUntil: "" } }
  );
}

// Marks an item as sold to one order. Only one order can ever win; repeating
// the call for the winning order succeeds again. An edit that is waiting for
// review does not cancel a payment that was already under way.
export function sellListingInDB(_id, orderId) {
  return listingCollection().findOneAndUpdate(
    {
      _id,
      $or: [
        { soldOrderId: orderId },
        {
          ...NOT_DELETED,
          status: { $in: ["approved", "pending"] },
          isHidden: { $ne: true },
        },
      ],
    },
    {
      $set: { status: "sold", soldOrderId: orderId, isFeatured: false },
      $unset: { reservedOrderId: "", reservedUntil: "" },
    },
    { returnDocument: "after" }
  );
}

// Puts an item back on the marketplace after its order was refunded.
export function relistListingInDB(_id, orderId) {
  return listingCollection().updateOne(
    { _id, soldOrderId: orderId, status: "sold" },
    { $set: { status: "approved", updatedAt: new Date() }, $unset: { soldOrderId: "" } }
  );
}
