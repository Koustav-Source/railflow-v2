// backend/server.js — RailFlow v2 Entry Point
// FIXES APPLIED:
//   CRITICAL-03: SameSite + httpOnly cookies (CSRF protection)
//   CRITICAL-04: Static asset cache changed from "1h" to "no-cache" (stale UI prevention)
//   CRITICAL-08: CORS restricted to explicit origins (not wildcard)
//   HIGH-05:     Improved global error handler (logs stack + request context)
//   HIGH-06:     MemoryStore warning — connect-mongo session store ready to enable

require("dotenv").config({ path: require("path").join(__dirname, "../.env") });

const express     = require("express");
const http        = require("http");
const { Server }  = require("socket.io");
const cors        = require("cors");
const session     = require("express-session");
const path        = require("path");
const compression = require("compression");
const rateLimit   = require("express-rate-limit");

const connectDB          = require("./config/db");
const seedDatabase       = require("./config/seed");
const { startSimulator } = require("./config/simulator");
const crossingRoutes     = require("./routes/crossingRoutes");
const authRoutes         = require("./routes/authRoutes");

const app        = express();
const httpServer = http.createServer(app);

// ── CORS Configuration (CRITICAL-08 fix) ────────────────────────
// In production, set ALLOWED_ORIGINS in .env
// e.g. ALLOWED_ORIGINS=https://railflow.example.gov.in
const isDev          = process.env.NODE_ENV !== "production";
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(",").map(o => o.trim())
  : ["http://localhost:3000", "http://127.0.0.1:3000"];

const corsOptions = {
  origin: isDev
    ? (origin, cb) => cb(null, true)           // dev: allow all for ease of testing
    : (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
        cb(new Error("CORS: origin not allowed — " + origin));
      },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
};

// ── Socket.io — tuned for higher concurrency ─────────────────────
const io = new Server(httpServer, {
  cors: {
    origin: isDev ? "*" : allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  },
  pingInterval: 25000,
  pingTimeout:  20000,
  maxHttpBufferSize: 1e6,          // 1 MB
  transports: ["websocket", "polling"],
});

app.set("io", io);

// ── Performance / security middleware ────────────────────────────
app.use(compression());
app.use(cors(corsOptions));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// ── Rate limiting ─────────────────────────────────────────────────
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 240,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many requests — please slow down." },
});
app.use("/api", apiLimiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many login attempts — try again later." },
});
app.use("/admin/login", authLimiter);

// ── Session middleware (CRITICAL-03 fix: SameSite + httpOnly) ────
// NOTE: For production, replace MemoryStore with connect-mongo:
//   const MongoStore = require("connect-mongo");
//   store: MongoStore.create({ mongoUrl: process.env.MONGO_URI })
app.use(session({
  secret: process.env.SESSION_SECRET || (() => {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET must be set in production environment");
    }
    console.warn("⚠️   SESSION_SECRET not set — using insecure default (dev only)");
    return "railflow_dev_secret_change_me";
  })(),
  resave:            false,
  saveUninitialized: false,
  cookie: {
    maxAge:   2 * 60 * 60 * 1000,  // 2 hours
    httpOnly: true,                 // CRITICAL-03: prevents JS access to cookie
    sameSite: "strict",             // CRITICAL-03: CSRF protection
    secure:   process.env.NODE_ENV === "production", // HTTPS only in production
  },
}));

// ── Serve frontend (CRITICAL-04 fix: no-cache during dev) ────────
// In production with a proper build pipeline, use hashed filenames instead.
app.use(express.static(path.join(__dirname, "../frontend"), {
  maxAge: isDev ? 0 : "1h",        // dev: always revalidate; prod: can cache
  etag:   true,
  setHeaders: isDev
    ? (res) => {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");
      }
    : undefined,
}));

// ── API routes ─────────────────────────────────────────────────────
app.use("/api",   crossingRoutes);
app.use("/admin", authRoutes);

// ── Health check ─────────────────────────────────────────────────
app.get("/api/health", async (req, res) => {
  const mongoose = require("mongoose");
  const dbState  = mongoose.connection.readyState;
  res.status(dbState === 1 ? 200 : 503).json({
    success:       dbState === 1,
    status:        dbState === 1 ? "healthy" : "degraded",
    uptime:        process.uptime(),
    uptimeHuman:   formatUptime(process.uptime()),
    db:            dbState === 1 ? "connected" : "disconnected",
    socketClients: io.engine.clientsCount,
    nodeVersion:   process.version,
    env:           process.env.NODE_ENV || "development",
    timestamp:     new Date().toISOString(),
  });
});

function formatUptime(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return `${h}h ${m}m ${s}s`;
}

// ── Page routes ─────────────────────────────────────────────────
app.get("/", (req, res) =>
  res.sendFile(path.join(__dirname, "../frontend/index.html")));

app.get("/admin/panel", (req, res) => {
  if (!req.session.isAdmin) return res.redirect("/admin/login");
  res.sendFile(path.join(__dirname, "../frontend/admin/panel.html"));
});

app.get("/admin/login", (req, res) =>
  res.sendFile(path.join(__dirname, "../frontend/admin/login.html")));

// ── 404 handler for unknown API routes ──────────────────────────
app.use("/api", (req, res) => {
  res.status(404).json({ success: false, message: "Endpoint not found" });
});

// ── Global error handler (HIGH-05 fix: full stack + context) ─────
app.use((err, req, res, next) => {
  const timestamp = new Date().toISOString();
  console.error(`[${timestamp}] Unhandled error on ${req.method} ${req.url}`);
  console.error(err.stack || err.message);

  // Never leak stack traces to clients in production
  const message = process.env.NODE_ENV === "production"
    ? "Internal server error"
    : err.message;

  res.status(err.status || 500).json({ success: false, message });
});

// ── Socket.io connection management ─────────────────────────────
io.on("connection", (socket) => {
  const clientTotal = io.engine.clientsCount;
  console.log(`🔌  Client connected: ${socket.id} (total: ${clientTotal})`);

  socket.on("disconnect", (reason) => {
    console.log(`🔌  Client disconnected: ${socket.id} (reason: ${reason}, total: ${io.engine.clientsCount})`);
  });

  socket.on("client:ping", () => socket.emit("server:pong", { time: Date.now() }));
});

// ── Start ────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;

const start = async () => {
  await connectDB();
  await seedDatabase();
  httpServer.listen(PORT, async () => {
    console.log(`\n🚦  RailFlow v2 running at http://localhost:${PORT}`);
    console.log(`🔐  Admin panel:        http://localhost:${PORT}/admin/login`);
    console.log(`📡  Socket.io ready`);
    console.log(`❤️   Health check:       http://localhost:${PORT}/api/health`);
    console.log(`🌍  Environment:         ${process.env.NODE_ENV || "development"}\n`);
    await startSimulator(io);
  });
};

start();