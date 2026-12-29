import express from "express";

const app = express();

app.use(express.json({ limit: "100kb" }));

app.get("/", (_req, res) => {
  res.json({ success: true, message: "Bechedaw.com API is running" });
});

app.get("/health", (_req, res) => {
  res.json({ success: true, status: "ok", uptime: Math.round(process.uptime()) });
});

export default app;
