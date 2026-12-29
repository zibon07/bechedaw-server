import cors from "cors";
import express from "express";
import { getClientUrl } from "./config/clientUrl.js";
import { databaseMiddleware } from "./middleware/databaseMiddleware.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import { generalLimiter } from "./middleware/rateLimiter.js";
import analyticsRoutes from "./module/analytics/route.js";
import assistantRoutes from "./module/assistant/route.js";
import categoryRoutes from "./module/category/route.js";
import conversationRoutes from "./module/conversation/route.js";
import listingRoutes from "./module/listing/route.js";
import notificationRoutes from "./module/notification/route.js";
import orderRoutes from "./module/order/route.js";
import paymentRoutes from "./module/payment/route.js";
import reviewRoutes from "./module/review/route.js";
import sellerApplicationRoutes from "./module/sellerApplication/route.js";
import userRoutes from "./module/user/route.js";
import wishlistRoutes from "./module/wishlist/route.js";

const app = express();

// Behind a hosting proxy, the visitor's real IP is in X-Forwarded-For.
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);

app.use(cors({ origin: getClientUrl() }));
app.use(generalLimiter);
app.use(express.json({ limit: "100kb" }));

app.get("/", (_req, res) => {
  res.json({ success: true, message: "Bechedaw.com API is running" });
});

// Everything below this line needs the database.
app.use(databaseMiddleware);

app.get("/health", (_req, res) => {
  res.json({ success: true, status: "ok", database: "connected" });
});

app.use("/users", userRoutes);
app.use("/categories", categoryRoutes);
app.use("/listings", listingRoutes);
app.use("/seller-applications", sellerApplicationRoutes);
app.use("/notifications", notificationRoutes);
app.use("/wishlist", wishlistRoutes);
app.use("/conversations", conversationRoutes);
app.use("/orders", orderRoutes);
app.use("/payments", paymentRoutes);
app.use("/reviews", reviewRoutes);
app.use("/analytics", analyticsRoutes);
app.use("/assistant", assistantRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
