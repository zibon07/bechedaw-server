import "dotenv/config";
import app from "./src/app.js";
import { connectDB } from "./src/config/db.js";

const PORT = process.env.PORT || 8000;

// Serverless platforms import the exported app instead of opening a port;
// there, databaseMiddleware connects on the first request.
if (!process.env.VERCEL) {
  try {
    await connectDB();
    app.listen(PORT, (error) => {
      if (error) {
        console.error("Failed to start server:", error.message);
        process.exit(1);
      }
      console.log(`Server is running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
}

export default app;
