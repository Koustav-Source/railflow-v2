// backend/controllers/crossingController.js
// ENHANCEMENTS:
//   MEDIUM-04: Coordinate validation for admin create/update (lat/lng range check)
//   General:   Improved error messages for validation failures

const Crossing      = require("../models/Crossing");
const ClosureEvent  = require("../models/ClosureEvent");
const TrainSchedule = require("../models/TrainSchedule");
const { applyStatusChange, calcETO } = require("../config/simulator");

// ── Validation helpers ────────────────────────────────────────────

function isValidLat(v) {
  const n = Number(v);
  return !isNaN(n) && n >= -90 && n <= 90;
}

function isValidLng(v) {
  const n = Number(v);
  return !isNaN(n) && n >= -180 && n <= 180;
}

function isPositiveNumber(v) {
  const n = Number(v);
  return !isNaN(n) && n > 0;
}

// ── GET /api/crossings ─────────────────────────────────────────────
const getAllCrossings = async (req, res) => {
  try {
    const { status, search, sort, page, limit } = req.query;
    const filter = {};

    if (status && ["OPEN","CLOSING","CLOSED"].includes(status)) {
      filter.status = status;
    }
    if (search) {
      filter.$or = [
        { crossingId: { $regex: search, $options: "i" } },
        { location:   { $regex: search, $options: "i" } },
      ];
    }

    let sortObj = { crossingId: 1 };
    if (sort) {
      const dir   = sort.startsWith("-") ? -1 : 1;
      const field = sort.replace(/^-/, "");
      const allowed = ["crossingId","location","status","avgClosureTime","totalClosures","lastUpdated","trafficLevel"];
      if (allowed.includes(field)) sortObj = { [field]: dir };
    }

    let query = Crossing.find(filter).sort(sortObj);

    let pagination = null;
    if (page || limit) {
      const p = Math.max(1, parseInt(page) || 1);
      const l = Math.min(100, Math.max(1, parseInt(limit) || 10));
      const total = await Crossing.countDocuments(filter);
      query = query.skip((p - 1) * l).limit(l);
      pagination = { page: p, limit: l, total, pages: Math.ceil(total / l) };
    }

    const crossings = await query.lean();
    const enriched  = crossings.map(c => ({ ...c, estimatedTimeToOpen: calcETO(c) }));

    res.status(200).json({ success: true, count: enriched.length, pagination, data: enriched });
  } catch (err) {
    console.error("getAllCrossings error:", err.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── GET /api/crossings/:id ─────────────────────────────────────────
const getCrossingById = async (req, res) => {
  try {
    const crossing = await Crossing.findOne({ crossingId: req.params.id }).lean();
    if (!crossing) return res.status(404).json({ success: false, message: "Crossing not found" });
    res.status(200).json({ success: true, data: { ...crossing, estimatedTimeToOpen: calcETO(crossing) } });
  } catch (err) {
    console.error("getCrossingById error:", err.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── POST /api/update-status ────────────────────────────────────────
const updateStatus = async (req, res) => {
  const { crossingId, status } = req.body;
  if (!crossingId || !status) {
    return res.status(400).json({ success: false, message: "crossingId and status are required" });
  }
  if (!["OPEN","CLOSING","CLOSED"].includes(status)) {
    return res.status(400).json({ success: false, message: "status must be OPEN, CLOSING, or CLOSED" });
  }
  try {
    const io = req.app.get("io");
    await applyStatusChange(crossingId, status, io);
    const crossing = await Crossing.findOne({ crossingId }).lean();
    if (!crossing) return res.status(404).json({ success: false, message: "Crossing not found" });
    res.status(200).json({ success: true, data: { ...crossing, estimatedTimeToOpen: calcETO(crossing) } });
  } catch (err) {
    console.error("updateStatus error:", err.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── POST /api/simulate ─────────────────────────────────────────────
const simulateRandom = async (req, res) => {
  try {
    const crossings = await Crossing.find().lean();
    if (!crossings.length) return res.status(404).json({ success: false, message: "No crossings registered" });
    const target    = crossings[Math.floor(Math.random() * crossings.length)];
    const statuses  = ["OPEN","CLOSING","CLOSED"].filter(s => s !== target.status);
    const newStatus = statuses[Math.floor(Math.random() * statuses.length)];
    const io = req.app.get("io");
    await applyStatusChange(target.crossingId, newStatus, io);
    res.status(200).json({ success: true, message: `${target.crossingId} → ${newStatus}` });
  } catch (err) {
    console.error("simulateRandom error:", err.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── GET /api/analytics ─────────────────────────────────────────────
const getAnalytics = async (req, res) => {
  try {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [hourly, summary, totalClosuresAgg, avgDurationAgg] = await Promise.all([
      ClosureEvent.aggregate([
        { $match: { timestamp: { $gte: since }, status: "CLOSED" } },
        { $group: { _id: { crossingId: "$crossingId", hour: { $hour: "$timestamp" } }, count: { $sum: 1 }, avgDuration: { $avg: "$closureDuration" } } },
        { $sort: { "_id.hour": 1 } },
      ]),
      ClosureEvent.aggregate([
        { $match: { timestamp: { $gte: since } } },
        { $group: { _id: "$crossingId", totalEvents: { $sum: 1 }, closures: { $sum: { $cond: [{ $eq: ["$status","CLOSED"] }, 1, 0] } }, avgDuration: { $avg: "$closureDuration" } } },
      ]),
      ClosureEvent.countDocuments({ timestamp: { $gte: since }, status: "CLOSED" }),
      ClosureEvent.aggregate([
        { $match: { timestamp: { $gte: since }, closureDuration: { $ne: null } } },
        { $group: { _id: null, avg: { $avg: "$closureDuration" } } },
      ]),
    ]);

    res.status(200).json({
      success: true,
      data: {
        hourly,
        summary,
        totals: {
          closures24h: totalClosuresAgg,
          avgDuration: avgDurationAgg.length ? Math.round(avgDurationAgg[0].avg) : 0,
        },
      },
    });
  } catch (err) {
    console.error("getAnalytics error:", err.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── GET /api/analytics/history ─────────────────────────────────────
const getHistory = async (req, res) => {
  try {
    const page       = Math.max(1, parseInt(req.query.page) || 1);
    const limit      = Math.min(100, Math.max(1, parseInt(req.query.limit) || 50));
    const crossingId = req.query.crossingId;
    const filter     = crossingId ? { crossingId } : {};
    const total      = await ClosureEvent.countDocuments(filter);
    const events     = await ClosureEvent.find(filter)
      .sort({ timestamp: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    res.status(200).json({
      success: true,
      data: events,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error("getHistory error:", err.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── GET /api/export/crossings ──────────────────────────────────────
const exportCrossingsCSV = async (req, res) => {
  try {
    const crossings = await Crossing.find().sort({ crossingId: 1 }).lean();
    const header = "Crossing ID,Location,Status,Traffic Level,Avg Closure (s),Total Closures,Latitude,Longitude,Last Updated\n";
    const rows = crossings.map(c => [
      c.crossingId,
      `"${c.location.replace(/"/g, '""')}"`,  // properly escape quotes in CSV
      c.status,
      c.trafficLevel,
      c.avgClosureTime,
      c.totalClosures || 0,
      c.lat,
      c.lng,
      new Date(c.lastUpdated).toISOString(),
    ].join(",")).join("\n");

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename=railflow-crossings-${Date.now()}.csv`);
    res.status(200).send(header + rows);
  } catch (err) {
    console.error("exportCrossingsCSV error:", err.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── GET /api/export/events ─────────────────────────────────────────
const exportEventsCSV = async (req, res) => {
  try {
    const since  = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const events = await ClosureEvent.find({ timestamp: { $gte: since } })
      .sort({ timestamp: -1 })
      .lean();
    const header = "Crossing ID,Status,Closure Duration (s),Timestamp\n";
    const rows = events.map(e => [
      e.crossingId, e.status, e.closureDuration ?? "", new Date(e.timestamp).toISOString(),
    ].join(",")).join("\n");

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename=railflow-events-${Date.now()}.csv`);
    res.status(200).send(header + rows);
  } catch (err) {
    console.error("exportEventsCSV error:", err.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── GET /api/trains ────────────────────────────────────────────────
const getTrainSchedules = async (req, res) => {
  try {
    const { crossingId } = req.query;
    const filter = crossingId ? { crossingIds: crossingId } : {};
    const trains = await TrainSchedule.find(filter).sort({ scheduledTime: 1 }).lean();
    res.status(200).json({ success: true, count: trains.length, data: trains });
  } catch (err) {
    console.error("getTrainSchedules error:", err.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── PUT /api/admin/crossing/:id ────────────────────────────────────
const adminUpdateCrossing = async (req, res) => {
  const { id }                            = req.params;
  const { location, avgClosureTime, lat, lng } = req.body;

  const update = {};

  if (location !== undefined) {
    if (!location.trim()) return res.status(400).json({ success: false, message: "Location cannot be empty" });
    update.location = location.trim();
  }
  if (avgClosureTime !== undefined) {
    if (!isPositiveNumber(avgClosureTime)) return res.status(400).json({ success: false, message: "avgClosureTime must be a positive number" });
    update.avgClosureTime = Number(avgClosureTime);
  }
  if (lat !== undefined) {
    if (!isValidLat(lat)) return res.status(400).json({ success: false, message: "lat must be a number between -90 and 90" });
    update.lat = Number(lat);
  }
  if (lng !== undefined) {
    if (!isValidLng(lng)) return res.status(400).json({ success: false, message: "lng must be a number between -180 and 180" });
    update.lng = Number(lng);
  }

  if (!Object.keys(update).length) {
    return res.status(400).json({ success: false, message: "No valid fields provided for update" });
  }

  try {
    const crossing = await Crossing.findOneAndUpdate(
      { crossingId: id }, update, { new: true, runValidators: true }
    ).lean();
    if (!crossing) return res.status(404).json({ success: false, message: "Crossing not found" });
    const io = req.app.get("io");
    if (io) io.emit("crossing:update", { ...crossing, estimatedTimeToOpen: calcETO(crossing) });
    res.status(200).json({ success: true, data: crossing });
  } catch (err) {
    console.error("adminUpdateCrossing error:", err.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── POST /api/admin/crossing ───────────────────────────────────────
const adminCreateCrossing = async (req, res) => {
  try {
    const { crossingId, location, lat, lng, avgClosureTime } = req.body;

    if (!crossingId || !crossingId.trim()) {
      return res.status(400).json({ success: false, message: "crossingId is required" });
    }
    if (!location || !location.trim()) {
      return res.status(400).json({ success: false, message: "location is required" });
    }
    if (lat !== undefined && !isValidLat(lat)) {
      return res.status(400).json({ success: false, message: "lat must be a number between -90 and 90" });
    }
    if (lng !== undefined && !isValidLng(lng)) {
      return res.status(400).json({ success: false, message: "lng must be a number between -180 and 180" });
    }
    if (avgClosureTime !== undefined && !isPositiveNumber(avgClosureTime)) {
      return res.status(400).json({ success: false, message: "avgClosureTime must be a positive number" });
    }

    const exists = await Crossing.findOne({ crossingId: crossingId.trim() });
    if (exists) return res.status(409).json({ success: false, message: "Crossing ID already exists" });

    const crossing = await Crossing.create({
      crossingId:     crossingId.trim(),
      location:       location.trim(),
      lat:            lat !== undefined ? Number(lat) : 22.5726,
      lng:            lng !== undefined ? Number(lng) : 88.3639,
      avgClosureTime: avgClosureTime !== undefined ? Number(avgClosureTime) : 120,
      status:         "OPEN",
      trafficLevel:   "LOW",
      totalClosures:  0,
    });

    const io = req.app.get("io");
    if (io) io.emit("crossing:new", { ...crossing.toObject(), estimatedTimeToOpen: 0 });

    res.status(201).json({ success: true, data: crossing });
  } catch (err) {
    console.error("adminCreateCrossing error:", err.message);
    if (err.code === 11000) return res.status(409).json({ success: false, message: "Crossing ID already exists" });
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── DELETE /api/admin/crossing/:id ────────────────────────────────
const adminDeleteCrossing = async (req, res) => {
  try {
    const crossing = await Crossing.findOneAndDelete({ crossingId: req.params.id });
    if (!crossing) return res.status(404).json({ success: false, message: "Crossing not found" });
    const io = req.app.get("io");
    if (io) io.emit("crossing:deleted", { crossingId: req.params.id });
    res.status(200).json({ success: true, message: `Deleted crossing ${req.params.id}` });
  } catch (err) {
    console.error("adminDeleteCrossing error:", err.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

module.exports = {
  getAllCrossings, getCrossingById, updateStatus, simulateRandom,
  getAnalytics, getHistory, exportCrossingsCSV, exportEventsCSV,
  getTrainSchedules, adminUpdateCrossing, adminCreateCrossing, adminDeleteCrossing,
};