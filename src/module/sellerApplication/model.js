import { getDB } from "../../config/db.js";

function applicationCollection() {
  return getDB().collection("sellerApplications");
}

export async function createApplicationInDB(data) {
  const application = {
    ...data,
    status: "pending",
    reviewedBy: null,
    reviewedAt: null,
    createdAt: new Date(),
  };
  const { insertedId } = await applicationCollection().insertOne(application);
  return { ...application, _id: insertedId };
}

export function getLatestApplicationFromDB(userId) {
  return applicationCollection().findOne({ userId }, { sort: { createdAt: -1 } });
}

export function getApplicationByIdFromDB(_id) {
  return applicationCollection().findOne({ _id });
}

export async function findApplicationsInDB(filter, { skip, limit }) {
  const [applications, total] = await Promise.all([
    applicationCollection()
      .aggregate([
        { $match: filter },
        { $sort: { createdAt: -1, _id: -1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: "users",
            localField: "userId",
            foreignField: "_id",
            pipeline: [{ $project: { name: 1, email: 1, profileImage: 1, role: 1 } }],
            as: "user",
          },
        },
        { $set: { user: { $first: "$user" } } },
      ])
      .toArray(),
    applicationCollection().countDocuments(filter),
  ]);
  return { applications, total };
}

// Matches only a pending application, so a decision is recorded once.
export function decideApplicationInDB(filter, { status, reason = null, reviewedBy }) {
  return applicationCollection().findOneAndUpdate(
    { ...filter, status: "pending" },
    { $set: { status, reason, reviewedBy, reviewedAt: new Date() } },
    { returnDocument: "after" }
  );
}

export function reopenApplicationInDB(_id) {
  return applicationCollection().updateOne(
    { _id },
    { $set: { status: "pending", reason: null, reviewedBy: null, reviewedAt: null } }
  );
}
