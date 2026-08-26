# 🚦 RailFlow v2.1 — Enterprise Railway Operations Platform

A full-stack, real-time railway level-crossing monitoring and management system for the Kolkata rail network. Built with Node.js, Express, MongoDB, and Socket.io — hardened for heavy traffic with compression, rate limiting, pagination, and CSV exports.

---

## 📁 Complete Project Structure

```
railflow-v2/
├── .env
├── package.json
├── README.md
│
├── backend/
│   ├── server.js                      ← Express + Socket.io + compression + rate limiting + health check
│   ├── config/
│   │   ├── db.js                      ← MongoDB connection
│   │   ├── seed.js                    ← Seeds 16 crossings + train schedules + 24h history
│   │   └── simulator.js               ← Auto-sim engine (OPEN→CLOSING→CLOSED loop)
│   ├── middleware/
│   │   └── auth.js                    ← Session guard for admin routes
│   ├── models/
│   │   ├── Crossing.js                ← Crossing schema (lat/lng, traffic, closures)
│   │   ├── ClosureEvent.js            ← Event log for analytics
│   │   └── TrainSchedule.js           ← Train schedule + affected crossings
│   ├── controllers/
│   │   ├── crossingController.js      ← CRUD, search/sort/pagination, CSV export, analytics
│   │   └── authController.js          ← Login / logout / check-auth
│   └── routes/
│       ├── crossingRoutes.js          ← All public + admin-protected routes
│       └── authRoutes.js              ← Auth routes
│
└── frontend/
    ├── index.html                     ← Main dashboard (4 tabs + mobile bottom nav)
    ├── css/
    │   ├── style.css                  ← Main dashboard + mobile bottom nav
    │   ├── admin.css                  ← Legacy admin styles (kept for compatibility)
    │   └── admin-panel.css            ← Enterprise admin theme (dark/cyber-blue, fully responsive)
    ├── js/
    │   ├── app.js                     ← Dashboard logic (Socket.io, map, charts, ETO, mobile nav sync)
    │   └── admin-panel.js             ← Admin UI layer: sidebar, KPIs, alerts, sorting, pagination, trains
    └── admin/
        ├── admin.js                   ← Core admin logic + delete/add-crossing/CSV export
        ├── login.html                 ← Admin login
        └── panel.html                 ← Admin control panel (8 sections)
```

---

## ⚙️ Prerequisites

| Tool    | Version | Notes              |
|---------|---------|--------------------|
| Node.js | ≥ 18.x  | JavaScript runtime |
| npm     | ≥ 9.x   | Package manager    |
| MongoDB | ≥ 6.x   | Local or Atlas     |

---

## 🚀 Getting Started

```bash
cd railflow-v2
npm install
mongod          # separate terminal
node backend/server.js
```

Expected output:
```
✅  MongoDB connected: 127.0.0.1
🌱  Seeded 16 crossings
📊  Seeded ~140 historical closure events
🚆  Seeded 8 train schedules
🚦  RailFlow v2 running at http://localhost:3000
🔐  Admin panel:        http://localhost:3000/admin/login
📡  Socket.io ready (compression + rate-limiting enabled)
❤️   Health check:       http://localhost:3000/api/health
🤖  Auto-simulator started for 16 crossings
```

| URL | Page |
|-----|------|
| `http://localhost:3000` | Live dashboard |
| `http://localhost:3000/admin/login` | Admin login (`admin` / `railflow2025`) |
| `http://localhost:3000/admin/panel` | Admin control panel |
| `http://localhost:3000/api/health` | Health check (uptime, DB, socket clients) |

---

## 🌐 API Reference

### Crossings
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/crossings` | List crossings — supports `?status=&search=&sort=&page=&limit=` |
| GET | `/api/crossings/:id` | Single crossing detail |
| POST | `/api/update-status` | Update one crossing's status |
| POST | `/api/simulate` | Random status change |

### Analytics
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/analytics` | 24h hourly data + per-crossing summary + network totals |
| GET | `/api/analytics/history` | Paginated closure event history — `?page=&limit=&crossingId=` |

### Exports (CSV)
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/export/crossings` | Download all crossings as CSV |
| GET | `/api/export/events` | Download last-24h events as CSV |

### Train Schedule
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/trains` | All scheduled trains — `?crossingId=` to filter |

### Admin (session required)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/admin/login` | Login (rate-limited: 20/15min) |
| POST | `/admin/logout` | Destroy session |
| GET | `/admin/check-auth` | Validate session |
| POST | `/api/admin/crossing` | Create new crossing |
| PUT | `/api/admin/crossing/:id` | Edit crossing metadata |
| DELETE | `/api/admin/crossing/:id` | Delete crossing |

### System
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check — DB status, uptime, socket client count |

---

## 🖥️ Main Dashboard Features

- **Dashboard tab** — live crossing cards, ETO countdown + progress bar
- **Map View** — Leaflet.js, colour-coded markers, click for popup details
- **Analytics** — Chart.js line chart (closures/hour) + per-crossing summary table
- **Activity Log** — filterable real-time event feed
- **Mobile bottom navigation** — replaces top tabs below 640px, syncs with tab state
- Browser notifications, toast pop-ups, manual simulate button, live clock

---

## 🔐 Admin Panel — 8 Sections

| Section | Highlights |
|---------|-----------|
| **Dashboard** | KPI cards, mini crossing grid, live activity feed, system metrics |
| **Crossings** | Sortable/paginated data table, search, filter chips, **Add/Edit/Delete** crossings, CSV export, bulk Open/Close/Simulate |
| **Sensors** | IR, Ultrasonic, ESP32, Power, Servo, Comms — future-ready hardware monitoring |
| **Analytics** | Network totals (closures/24h, avg duration, active crossings, scheduled trains), hourly chart, status doughnut, CSV export |
| **Train Schedule** | 8 seeded trains with affected-crossing routes, direction, delay status |
| **Alerts** | Auto-derived alerts: stuck gates, high traffic, sensor-pending — severity-coded, dismissible |
| **Activity Log** | Full audit trail, filterable by status |
| **Settings** | Backend config, simulator parameters, version info |

### New in v2.1
- ➕ **Add Crossing** modal — register new crossings on the fly
- 🗑️ **Delete Crossing** — remove crossings with confirmation
- 📊 **Sortable table columns** — click any header to sort asc/desc
- 📄 **Pagination** — 5/10/25/50/All per page
- 📥 **CSV exports** — crossings list & 24h event log
- 🚆 **Train Schedule module** — 8 trains mapped to affected crossings
- 📱 **Deep mobile redesign** — 2-column KPIs, stacked actions, full-width modals, touch-friendly 40px tap targets

---

## 🛡️ Performance & Security Hardening

- **gzip compression** on all responses (`compression` middleware)
- **API rate limiting** — 240 req/min per IP on `/api/*`
- **Auth rate limiting** — 20 attempts/15min on `/admin/login`
- **Static asset caching** — 1h max-age + ETags
- **Body size limits** — 1MB JSON payload cap
- **Socket.io tuning** — ping interval/timeout configured, transport fallback, buffer limits
- **Global error handler** — no stack traces leaked to clients
- **404 handler** for unmatched API routes
- **Health check endpoint** for load balancers/uptime monitors

---

## 🚆 Network Coverage — 16 Crossings

KOL-001 Ballygunge · KOL-002 Tollygunge · KOL-003 Dum Dum · KOL-004 Howrah · KOL-005 Park Street · KOL-006 Behala · KOL-007 Sealdah · KOL-008 Garia · KOL-009 Baranagar · KOL-010 Sonarpur · KOL-011 Liluah · KOL-012 Shyamnagar · KOL-013 Naihati · KOL-014 Barasat · KOL-015 Maheshtala · KOL-016 Budge Budge

---

## 🤖 Auto-Simulation Engine

```
OPEN → (8-20s) → CLOSING → (3s) → CLOSED → (10-25s) → OPEN → ...
```
Staggered 4s per crossing (16 × 4s = 64s full network cycle offset). Every transition writes a `ClosureEvent` and broadcasts via Socket.io.

---

## 🛠️ Troubleshooting

| Problem | Solution |
|---------|----------|
| `MongoDB connection error` | Ensure `mongod` is running; check `MONGO_URI` |
| `429 Too Many Requests` | Rate limit hit — wait 60s (API) or 15min (login) |
| `EADDRINUSE` on port 3000 | Change `PORT` in `.env` |
| CSV download empty | Ensure DB has been seeded (check startup logs) |
| Admin panel redirects to login | Session expired — log in again |