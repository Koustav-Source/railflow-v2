// backend/models/Crossing.js
// ENHANCEMENT: Added compound index on (status, lastUpdated) for
// the most common dashboard query: crossings grouped by status, sorted by recency.

const mongoose = require("mongoose");

const CrossingSchema = new mongoose.Schema({
  crossingId:     { type: String, required: true, unique: true, trim: true, index: true },
  location:       { type: String, required: true, trim: true },
  lat:            { type: Number, required: true },
  lng:            { type: Number, required: true },
  status:         { type: String, enum: ["OPEN", "CLOSING", "CLOSED"], default: "OPEN" },
  avgClosureTime: { type: Number, default: 120, min: 1 },
  trafficLevel:   { type: String, enum: ["LOW", "MEDIUM", "HIGH"], default: "LOW" },
  totalClosures:  { type: Number, default: 0 },
  lastUpdated:    { type: Date,   default: Date.now },
});

// ── Indexes ───────────────────────────────────────────────────────

// The dashboard "filter by status + sort by lastUpdated" query
CrossingSchema.index({ status: 1, lastUpdated: -1 });

// Text search on crossingId and location (used by the search bar)
CrossingSchema.index({ location: "text", crossingId: "text" });

module.exports = mongoose.model("Crossing", CrossingSchema);