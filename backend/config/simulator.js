// backend/config/simulator.js
// HIGH-04 FIX: Disabled by default in production.
// LOW-03 FIX: Simulator logs suppressible via LOG_LEVEL=info.

const Crossing     = require("../models/Crossing");
const ClosureEvent = require("../models/ClosureEvent");

const TIMING = {
  OPEN:    { min: 8,  max: 20 },
  CLOSING: { min: 3,  max: 3  },
  CLOSED:  { min: 10, max: 25 },
};

const STAGGER_MS      = 4000;
const TRAFFIC_WEIGHTS = { HIGH: 2.2, MEDIUM: 1.4, LOW: 1.0 };

const rand   = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const randMs = (timing, multiplier = 1) => rand(timing.min, timing.max) * 1000 * multiplier;

let isSimulatorRunning = false;
const activeTimers     = new Map();

const calcETO = (crossing) => {
  if (crossing.status === "OPEN")    return 0;
  if (crossing.status === "CLOSING") return Math.round((crossing.avgClosureTime || 120) * 0.8);
  return crossing.avgClosureTime || 120;
};

const applyStatusChange = async (crossingId, newStatus, io) => {
  const isDev = process.env.LOG_LEVEL !== "info";
  try {
    const update = { status: newStatus, lastUpdated: new Date() };
    if (newStatus === "CLOSED")  { update.$inc = { totalClosures: 1 }; update.trafficLevel = "HIGH"; }
    if (newStatus === "OPEN")    { update.trafficLevel = "LOW"; }

    const crossing = await Crossing.findOneAndUpdate(
      { crossingId }, update, { new: true }
    ).lean();

    if (!crossing) return null;

    const event = { crossingId, status: newStatus, timestamp: new Date() };
    if (newStatus === "OPEN" && crossing.totalClosures > 0) {
      event.closureDuration = crossing.avgClosureTime;
    }
    await ClosureEvent.create(event);

    const payload = { ...crossing, estimatedTimeToOpen: calcETO(crossing) };
    if (io) io.emit("crossing:update", payload);

    if (isDev) {
      const icon = newStatus === "OPEN" ? "🟢" : newStatus === "CLOSING" ? "🟡" : "🔴";
      console.log(`${icon}  [SIM] ${crossingId} → ${newStatus}`);
    }
    return crossing;
  } catch (err) {
    console.error(`[SIM] applyStatusChange error for ${crossingId}:`, err.message);
    return null;
  }
};

const scheduleCrossing = (crossing, io) => {
  const { crossingId, status, trafficLevel } = crossing;
  const multiplier = TRAFFIC_WEIGHTS[trafficLevel] || 1.0;

  let nextStatus, delay;
  switch (status) {
    case "OPEN":    nextStatus = "CLOSING"; delay = randMs(TIMING.OPEN, multiplier); break;
    case "CLOSING": nextStatus = "CLOSED";  delay = randMs(TIMING.CLOSING); break;
    default:        nextStatus = "OPEN";    delay = randMs(TIMING.CLOSED, multiplier); break;
  }

  const timer = setTimeout(async () => {
    if (!isSimulatorRunning) return;
    const updated = await applyStatusChange(crossingId, nextStatus, io);
    if (updated && isSimulatorRunning) {
      scheduleCrossing({ ...updated, trafficLevel: updated.trafficLevel || "LOW" }, io);
    }
  }, delay);

  activeTimers.set(crossingId, timer);
};

const startSimulator = async (io) => {
  const isProd       = process.env.NODE_ENV === "production";
  const forceEnabled = process.env.ENABLE_SIMULATOR === "true";

  if (isProd && !forceEnabled) {
    console.log("ℹ️   Simulator disabled in production (set ENABLE_SIMULATOR=true to override)");
    return;
  }
  if (isSimulatorRunning) {
    console.warn("⚠️   Simulator already running");
    return;
  }

  const crossings = await Crossing.find().lean();
  if (!crossings.length) {
    console.warn("⚠️   No crossings found — simulator not started");
    return;
  }

  isSimulatorRunning = true;
  console.log(`🚦  Simulator starting for ${crossings.length} crossings…`);

  crossings.forEach((crossing, index) => {
    setTimeout(() => {
      if (isSimulatorRunning) scheduleCrossing(crossing, io);
    }, index * STAGGER_MS);
  });

  console.log(`🚦  Simulator active (stagger: ${STAGGER_MS}ms, env: ${process.env.NODE_ENV || "development"})`);
};

const stopSimulator = () => {
  isSimulatorRunning = false;
  activeTimers.forEach(timer => clearTimeout(timer));
  activeTimers.clear();
  console.log("🛑  Simulator stopped");
};

module.exports = { startSimulator, stopSimulator, applyStatusChange, calcETO };