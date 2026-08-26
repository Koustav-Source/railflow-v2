# RailFlow V2 — Production Dockerfile
# Phase 3 Enhancement: Docker containerisation for enterprise deployment

FROM node:20-alpine AS base
WORKDIR /app

# Install dependencies first (better layer caching)
COPY backend/package*.json ./backend/
RUN cd backend && npm ci --only=production

# Copy application code
COPY backend/ ./backend/
COPY frontend/ ./frontend/

# ── Production environment ────────────────────────────────────────
ENV NODE_ENV=production
ENV PORT=3000

# Non-root user for security
RUN addgroup -g 1001 -S railflow && \
    adduser -S railflow -u 1001 -G railflow
RUN chown -R railflow:railflow /app
USER railflow

EXPOSE 3000

# Health check for container orchestrators
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/health | grep -q '"status":"healthy"' || exit 1

CMD ["node", "backend/server.js"]