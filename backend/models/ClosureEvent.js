// backend/models/ClosureEvent.js
// ENHANCEMENT: Added compound indexes for analytics query performance (HIGH-01)
// The analytics aggregation queries filter on (timestamp + status) and
// (crossingId + timestamp) frequently — compound indexes dramatically
// improve query performance at scale (100k+ records).

const mongoose = require("mongoose");

const ClosureEventSchema = new mongoose.Schema({
  crossingId:      { type: String, required: true },
  status:          { type: String, enum: ["OPEN", "CLOSING", "CLOSED"], required: true },
  closureDuration: { type: Number, default: null },
  timestamp:       { type: Date,   default: Date.now },
});

// ── Indexes ───────────────────────────────────────────────────────

// Primary analytics query: { timestamp: { $gte: since }, status: "CLOSED" }
ClosureEventSchema.index({ timestamp: -1, status: 1 });

// Per-crossing history queries and aggregations
ClosureEventSchema.index({ crossingId: 1, timestamp: -1 });

// Single-field timestamp index for range queries without status filter
ClosureEventSchema.index({ timestamp: -1 });

module.exports = mongoose.model("ClosureEvent", ClosureEventSchema);