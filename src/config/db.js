import { MongoClient } from "mongodb";
import { createIndexes } from "./indexes.js";

let client;
let database;
let connectionPromise;

// The promise is cached so simultaneous requests share one connection.
export async function connectDB() {
  if (database) return database;

  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured");
  }

  if (!connectionPromise) {
    client = new MongoClient(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
    });

    connectionPromise = client
      .connect()
      .then(async () => {
        const db = client.db(process.env.DB_NAME || "bechedaw");
        await createIndexes(db);
        database = db;
        console.log("Successfully connected to MongoDB");
        return database;
      })
      .catch(async (error) => {
        await client.close().catch(() => {});
        client = undefined;
        connectionPromise = undefined;
        throw error;
      });
  }

  return connectionPromise;
}

export function getDB() {
  if (!database) {
    throw new Error("Database is not connected. Call connectDB() first.");
  }
  return database;
}

// For scripts. The server keeps its connection open.
export async function closeDB() {
  await client?.close();
  client = undefined;
  database = undefined;
  connectionPromise = undefined;
}
