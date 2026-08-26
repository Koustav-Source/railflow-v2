// backend/middleware/logger.js
// Phase 2 Enhancement: Structured request logging with Winston
//
// This replaces ad-hoc console.log request output with structured,
// level-controlled JSON logs suitable for forwarding to ELK, Datadog,
// CloudWatch, or any log aggregator.
//
// Usage: app.use(require('./middleware/logger').requestLogger);
//
// Log levels: error > warn > info > http > debug
//   - Development: all levels printed to console
//   - Production:  only info+ written to file + console

const fs   = require("fs");
const path = require("path");

// ── Try to use winston; gracefully fall back to console if not installed ──
let winston;
try {
  winston = require("winston");
} catch (_) {
  // winston not yet installed — fall back to a console-based stub
  winston = null;
}

// ── Log directory ─────────────────────────────────────────────────
const LOG_DIR = path.join(__dirname, "../../logs");
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

// ── Logger factory ─────────────────────────────────────────────────
const createLogger = () => {
  if (!winston) {
    // Minimal console stub if winston not installed
    return {
      info:  (...a) => console.info(...a),
      warn:  (...a) => console.warn(...a),
      error: (...a) => console.error(...a),
      debug: (...a) => process.env.DEBUG && console.debug(...a),
      http:  (...a) => process.env.HTTP_LOG && console.log(...a),
    };
  }

  const isDev = process.env.NODE_ENV !== "production";

  const { combine, timestamp, json, colorize, printf } = winston.format;

  const devFormat = combine(
    colorize(),
    timestamp({ format: "HH:mm:ss" }),
    printf(({ level, message, timestamp: ts, ...meta }) => {
      const metaStr = Object.keys(meta).length ? " " + JSON.stringify(meta) : "";
      return `[${ts}] ${level}: ${message}${metaStr}`;
    })
  );

  const prodFormat = combine(timestamp(), json());

  const transports = [
    new winston.transports.Console({
      level:  isDev ? "debug" : "info",
      format: isDev ? devFormat : prodFormat,
    }),
  ];

  if (!isDev) {
    // In production, also write to rotating log files
    transports.push(
      new winston.transports.File({
        filename: path.join(LOG_DIR, "error.log"),
        level:    "error",
        format:   prodFormat,
        maxsize:  10 * 1024 * 1024,  // 10 MB
        maxFiles: 5,
      }),
      new winston.transports.File({
        filename: path.join(LOG_DIR, "combined.log"),
        level:    "info",
        format:   prodFormat,
        maxsize:  10 * 1024 * 1024,
        maxFiles: 10,
      })
    );
  }

  return winston.createLogger({
    level:       isDev ? "debug" : "info",
    transports,
    exitOnError: false,
  });
};

const logger = createLogger();

// ── Express request logging middleware ─────────────────────────────
const requestLogger = (req, res, next) => {
  const start = Date.now();

  res.on("finish", () => {
    const duration = Date.now() - start;
    const level    = res.statusCode >= 500 ? "error"
                   : res.statusCode >= 400 ? "warn"
                   : "http";

    logger[level]?.(`${req.method} ${req.originalUrl}`, {
      status:   res.statusCode,
      duration: `${duration}ms`,
      ip:       req.ip,
      ua:       req.get("user-agent")?.substring(0, 80) || "-",
    }) ?? logger.info(`${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`);
  });

  next();
};

module.exports = { logger, requestLogger };