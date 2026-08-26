// backend/models/TrainSchedule.js
// Indexes added for common query patterns.

const mongoose = require("mongoose");

const TrainScheduleSchema = new mongoose.Schema({
  trainNumber:   { type: String, required: true, trim: true },
  trainName:     { type: String, required: true, trim: true },
  crossingIds:   { type: [String], default: [] },
  scheduledTime: { type: String, required: true },
  direction:     { type: String, enum: ["UP", "DOWN"], default: "UP" },
  type:          { type: String, enum: ["Rajdhani", "Express", "Mail/Express", "Local", "Freight"], default: "Express" },
  status:        { type: String, enum: ["On Time", "Delayed", "Cancelled"], default: "On Time" },
  delayMinutes:  { type: Number, default: 0 },
  platform:      { type: String, default: "" },
  notes:         { type: String, default: "" },
  createdAt:     { type: Date, default: Date.now },
  updatedAt:     { type: Date, default: Date.now },
});

TrainScheduleSchema.pre("save", function(next) {
  this.updatedAt = new Date();
  next();
});

TrainScheduleSchema.index({ scheduledTime: 1 });
TrainScheduleSchema.index({ crossingIds: 1 });
TrainScheduleSchema.index({ status: 1 });

module.exports = mongoose.model("TrainSchedule", TrainScheduleSchema);