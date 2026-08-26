// backend/config/db.js
// ENHANCED:
//   - Connection options tuned for production stability
//   - Retry logic with exponential backoff (up to 5 attempts)
//   - Graceful shutdown on SIGINT / SIGTERM
//   - Meaningful connection lifecycle logging

const mongoose = require("mongoose");

const MAX_RETRIES    = 5;
const RETRY_DELAY_MS = 3000; // 3 seconds base delay

const connectDB = async (attempt = 1) => {
  const uri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/railflow_v2";

  try {
    await mongoose.connect(uri, {
      maxPoolSize:              10,
      minPoolSize:              2,
      serverSelectionTimeoutMS: 8000,
      socketTimeoutMS:          30000,
      connectTimeoutMS:         10000,
      heartbeatFrequencyMS:     10000,
    });

    const host = mongoose.connection.host;
    const db   = mongoose.connection.name;
    console.log(`🍃  MongoDB connected → ${host} / ${db}`);

  } catch (err) {
    console.error(`❌  MongoDB connection attempt ${attempt}/${MAX_RETRIES} failed: ${err.message}`);

    if (attempt < MAX_RETRIES) {
      const delay = RETRY_DELAY_MS * attempt;
      console.log(`⏳  Retrying in ${delay / 1000}s…`);
      await new Promise(r => setTimeout(r, delay));
      return connectDB(attempt + 1);
    }

    console.error("❌  MongoDB connection failed after max retries. Exiting.");
    process.exit(1);
  }
};

mongoose.connection.on("disconnected", () => {
  console.warn("⚠️   MongoDB disconnected");
});

mongoose.connection.on("reconnected", () => {
  console.log("🍃  MongoDB reconnected");
});

mongoose.connection.on("error", (err) => {
  console.error("❌  MongoDB error:", err.message);
});

const gracefulShutdown = async (signal) => {
  console.log(`\n🛑  ${signal} received — closing MongoDB connection…`);
  try {
    await mongoose.connection.close();
    console.log("🍃  MongoDB connection closed cleanly.");
  } catch (err) {
    console.error("MongoDB close error:", err.message);
  }
  process.exit(0);
};

process.on("SIGINT",  () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));

module.exports = connectDB;