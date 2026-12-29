import "dotenv/config";
import app from "./src/app.js";

const PORT = process.env.PORT || 8000;

// Serverless platforms import the exported app instead of opening a port.
if (!process.env.VERCEL) {
  app.listen(PORT, (error) => {
    if (error) {
      console.error("Failed to start server:", error.message);
      process.exit(1);
    }
    console.log(`Server is running on port ${PORT}`);
  });
}

export default app;
