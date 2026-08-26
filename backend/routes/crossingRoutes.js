// backend/routes/crossingRoutes.js
// CRITICAL-09 FIX: update-status and simulate are protected in production.

const express    = require("express");
const router     = express.Router();
const { requireAdmin } = require("../middleware/auth");

const {
  getAllCrossings,
  getCrossingById,
  updateStatus,
  simulateRandom,
  getAnalytics,
  getHistory,
  exportCrossingsCSV,
  exportEventsCSV,
  getTrainSchedules,
  adminUpdateCrossing,
  adminCreateCrossing,
  adminDeleteCrossing,
} = require("../controllers/crossingController");

// Conditional auth: open in dev, protected in production
const authConditional = process.env.NODE_ENV === "production"
  ? requireAdmin
  : (req, res, next) => next();

// Public read routes
router.get("/crossings",          getAllCrossings);
router.get("/crossings/:id",      getCrossingById);
router.get("/analytics",          getAnalytics);
router.get("/analytics/history",  getHistory);
router.get("/trains",             getTrainSchedules);
router.get("/export/crossings",   exportCrossingsCSV);
router.get("/export/events",      exportEventsCSV);

// Status mutation routes (protected in production)
router.post("/update-status",     authConditional, updateStatus);
router.post("/simulate",          authConditional, simulateRandom);

// Admin CRUD (always protected)
router.post("/admin/crossing",         requireAdmin, adminCreateCrossing);
router.put("/admin/crossing/:id",      requireAdmin, adminUpdateCrossing);
router.delete("/admin/crossing/:id",   requireAdmin, adminDeleteCrossing);

module.exports = router;