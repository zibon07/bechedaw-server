import express from "express";
import { databaseMiddleware } from "./middleware/databaseMiddleware.js";

const app = express();

app.use(express.json({ limit: "100kb" }));

app.get("/", (_req, res) => {
  res.json({ success: true, message: "Bechedaw.com API is running" });
});

// Everything below this line needs the database.
app.use(databaseMiddleware);

app.get("/health", (_req, res) => {
  res.json({ success: true, status: "ok", database: "connected" });
});

export default app;
