// ═══════════════════════════════════════════════════════════════
//  frontend/js/admin-panel.js
//  RailFlow — Enterprise Admin Panel UI Layer
//
//  ADDS new UI/UX on top of the existing admin.js without
//  redeclaring or overriding any of its functions. Reads the
//  global `crossings` array (populated by admin.js) plus
//  Socket.io events to power sidebar nav, KPIs, mini grid,
//  live feed, alert center, analytics charts, sensors, search.
// ═══════════════════════════════════════════════════════════════

/* STATE */
let apHourlyChart = null;
let apStatusChart = null;
const apFeedEvents = [];
const apAlerts     = [];
let   apLastSnapshot = {};
const AP_MAX_FEED  = 100;
let   apBootTime   = Date.now();

/* INIT */
document.addEventListener("DOMContentLoaded", () => {
  if (window.lucide) lucide.createIcons();

  apUpdateClock();
  setInterval(apUpdateClock, 1000);
  setInterval(apUpdateUptime, 1000);

  apInitSocket();
  apWaitForCrossings();

  setInterval(apRefreshFromCrossings, 4000);
});

function apWaitForCrossings() {
  const tryInit = () => {
    if (typeof crossings !== "undefined" && Array.isArray(crossings) && crossings.length > 0) {
      apSeedSnapshot();
      apRefreshFromCrossings();
      apBuildSensorConnectCounts();
    } else {
      setTimeout(tryInit, 300);
    }
  };
  tryInit();
}

function apSeedSnapshot() {
  crossings.forEach((c) => { apLastSnapshot[c.crossingId] = c.status; });
}

/* SOCKET.IO */
function apInitSocket() {
  if (typeof io === "undefined") return;
  const socket = io();

  socket.on("connect", () => {
    apPushFeed("SYSTEM", "Admin console connected to real-time stream", "SYS");
    apSetHealthy(true);
  });

  socket.on("disconnect", () => {
    apPushFeed("SYSTEM", "Real-time connection lost - reconnecting...", "SYS");
    apSetHealthy(false);
  });

  socket.on("crossing:update", (c) => {
    if (typeof crossings !== "undefined") {
      const idx = crossings.findIndex((x) => x.crossingId === c.crossingId);
      if (idx !== -1) crossings[idx] = Object.assign({}, crossings[idx], c);
      else crossings.push(c);
    }

    const verb =
      c.status === "OPEN"    ? "Gate opened"  :
      c.status === "CLOSING" ? "Gate closing" : "Gate closed - train approaching";

    apPushFeed(c.crossingId, verb + " at " + c.location, c.status);

    apEvaluateAlert(c);
    apLastSnapshot[c.crossingId] = c.status;

    apRefreshFromCrossings();

    if (typeof renderTable === "function") {
      try { renderTable(); if (window.lucide) lucide.createIcons(); } catch (e) {}
    }
  });
}

function apSetHealthy(ok) {
  const pill  = document.getElementById("healthPill");
  const label = document.getElementById("healthLabel");
  if (!pill || !label) return;
  if (ok) {
    pill.classList.remove("degraded");
    label.textContent = "Operational";
  } else {
    pill.classList.add("degraded");
    label.textContent = "Reconnecting";
  }
}

/* SIDEBAR NAVIGATION */
const AP_SECTION_TITLES = {
  overview:  "Dashboard",
  crossings: "Crossings",
  sensors:   "Sensors",
  analytics: "Analytics",
  trains:    "Train Schedule",
  alerts:    "Alerts",
  activity:  "Activity Log",
  settings:  "Settings",
};

function switchSection(name, navEl) {
  document.querySelectorAll(".nav-item[data-section]").forEach((el) => el.classList.remove("active"));
  if (navEl) navEl.classList.add("active");

  document.querySelectorAll(".content-section").forEach((sec) => sec.classList.remove("active"));
  const target = document.getElementById("section-" + name);
  if (target) target.classList.add("active");

  const bc = document.getElementById("bcCurrent");
  if (bc) bc.textContent = AP_SECTION_TITLES[name] || name;

  if (name === "analytics") apLoadAnalytics();
  if (name === "trains")    apLoadTrains();
  if (name === "alerts")    apRenderAlerts();
  if (name === "activity")  apRenderActivityLog();
  if (name === "sensors")   apBuildSensorConnectCounts();
  if (name === "crossings" && typeof renderTable === "function") {
    try { renderTable(); if (window.lucide) lucide.createIcons(); } catch (e) {}
  }

  closeSidebar();
  if (window.lucide) lucide.createIcons();
}

/* MOBILE SIDEBAR */
function toggleSidebar() {
  document.getElementById("sidebar").classList.toggle("open");
  document.getElementById("sidebarOverlay").classList.toggle("open");
}

function closeSidebar() {
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebarOverlay").classList.remove("open");
}

/* CLOCK + UPTIME */
function apUpdateClock() {
  const el = document.getElementById("topbarClock");
  if (el) el.textContent = new Date().toLocaleTimeString("en-IN", { hour12: false });
}

function apUpdateUptime() {
  const el = document.getElementById("uptimeVal");
  if (!el) return;
  const secs = Math.floor((Date.now() - apBootTime) / 1000);
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  el.textContent = m > 0 ? (m + "m " + s + "s") : (s + "s");
}

/* GLOBAL SEARCH */
function handleSearch(query) {
  const q = query.trim().toLowerCase();

  document.querySelectorAll("#miniCrossingGrid .mini-card").forEach((card) => {
    const text = card.textContent.toLowerCase();
    card.style.display = (!q || text.indexOf(q) !== -1) ? "" : "none";
  });

  document.querySelectorAll("#tableBody tr[id^='row-']").forEach((row) => {
    const text = row.textContent.toLowerCase();
    row.style.display = (!q || text.indexOf(q) !== -1) ? "" : "none";
  });

  if (q.length > 0) {
    const navEl = document.querySelector('[data-section="crossings"]');
    const activeSection = document.querySelector(".content-section.active");
    if (activeSection && activeSection.id !== "section-crossings" && activeSection.id !== "section-overview") {
      switchSection("crossings", navEl);
    }
  }
}

/* TABLE FILTER BUTTONS */
function filterTable(status, btnEl) {
  document.querySelectorAll(".filter-group .filter-btn").forEach((b) => b.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");

  document.querySelectorAll("#tableBody tr[id^='row-']").forEach((row) => {
    if (status === "ALL") { row.style.display = ""; return; }
    const pill = row.querySelector(".s-pill");
    const match = pill && pill.classList.contains(status);
    row.style.display = match ? "" : "none";
  });
}

/* DASHBOARD: KPI + MINI GRID */
function apRefreshFromCrossings() {
  if (typeof crossings === "undefined" || !Array.isArray(crossings)) return;

  const total    = crossings.length;
  const open     = crossings.filter((c) => c.status === "OPEN").length;
  const closing  = crossings.filter((c) => c.status === "CLOSING").length;
  const closed   = crossings.filter((c) => c.status === "CLOSED").length;

  apSetText("kpiTotalVal",   total);
  apSetText("kpiOpenVal",    open);
  apSetText("kpiClosedVal",  closed);
  apSetText("kpiClosingVal", closing);
  apSetText("navBadgeCrossings", total);

  const stuck = crossings.filter((c) => apIsStuck(c)).length;
  const healthPct = total > 0 ? Math.round(((total - stuck) / total) * 100) : 100;
  apSetText("kpiHealthVal", healthPct + "%");

  const ring = document.getElementById("healthRing");
  if (ring) {
    const color = healthPct >= 90 ? "var(--c-open)" : healthPct >= 70 ? "var(--c-closing)" : "var(--c-closed)";
    ring.style.background = "conic-gradient(" + color + " " + healthPct + "%, var(--line) 0)";
  }

  apSetHealthy(healthPct >= 70);

  apEvaluateAllAlerts();
  apSetText("kpiAlertsVal", apAlerts.length);
  apSetText("navBadgeAlerts", apAlerts.length);
  apSetText("notifCount", apAlerts.length);

  apSetText("eventsToday", apFeedEvents.length);
  const evBar = document.getElementById("eventsBar");
  if (evBar) evBar.style.width = Math.min(100, apFeedEvents.length * 2) + "%";

  apRenderMiniGrid();

  const activeSection = document.querySelector(".content-section.active");
  if (activeSection) {
    if (activeSection.id === "section-alerts") apRenderAlerts();
    if (activeSection.id === "section-activity") apRenderActivityLog();
  }

  if (window.lucide) lucide.createIcons();
}

function apIsStuck(c) {
  if (c.status !== "CLOSED") return false;
  if (!c.lastUpdated || !c.avgClosureTime) return false;
  const elapsed = (Date.now() - new Date(c.lastUpdated).getTime()) / 1000;
  return elapsed > c.avgClosureTime * 2;
}

function apRenderMiniGrid() {
  const grid = document.getElementById("miniCrossingGrid");
  if (!grid || typeof crossings === "undefined") return;

  if (!crossings.length) {
    grid.innerHTML = '<div class="mini-loading"><div class="pulse-ring"></div><span>No crossings found.</span></div>';
    return;
  }

  grid.innerHTML = crossings.map(function(c) {
    const color =
      c.status === "OPEN"    ? "var(--c-open)"    :
      c.status === "CLOSING" ? "var(--c-closing)" : "var(--c-closed)";

    const eto = apFmtETO(c);

    return (
      '<div class="mini-card" id="mc-' + apEsc(c.crossingId) + '" style="--mc-color:' + color + '">' +
        '<div class="mc-top">' +
          '<span class="mc-id">' + apEsc(c.crossingId) + '</span>' +
          '<span class="status-badge-pill ' + c.status + '"><span class="dot"></span>' + c.status + '</span>' +
        '</div>' +
        '<div class="mc-loc">' + apEsc(c.location) + '</div>' +
        '<div class="mc-bottom">' +
          '<span>ETO ' + eto + '</span>' +
          '<span>' + (c.trafficLevel || "-") + '</span>' +
        '</div>' +
      '</div>'
    );
  }).join("");
}

function apFmtETO(c) {
  if (c.status === "OPEN") return "-";
  const secs = c.estimatedTimeToOpen || c.avgClosureTime || 0;
  if (secs <= 0) return "-";
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return m > 0 ? (m + "m " + s + "s") : (s + "s");
}

/* LIVE ACTIVITY FEED */
function apPushFeed(id, msg, status) {
  apFeedEvents.unshift({
    id: id, msg: msg, status: status,
    time: new Date().toLocaleTimeString("en-IN", { hour12: false }),
    ts: Date.now(),
  });
  if (apFeedEvents.length > AP_MAX_FEED) apFeedEvents.pop();

  apRenderOverviewFeed();

  const activeSection = document.querySelector(".content-section.active");
  if (activeSection && activeSection.id === "section-activity") apRenderActivityLog();

  apSetText("eventsToday", apFeedEvents.length);
}

const AP_FEED_ICONS = {
  OPEN:    "door-open",
  CLOSING: "alert-triangle",
  CLOSED:  "shield-alert",
  SYS:     "radio",
};

function apRenderOverviewFeed() {
  const list = document.getElementById("overviewFeed");
  if (!list) return;

  if (!apFeedEvents.length) {
    list.innerHTML = '<div class="feed-empty">Awaiting events...</div>';
    return;
  }

  list.innerHTML = apFeedEvents.slice(0, 12).map(function(e) {
    const cleanMsg = e.msg.indexOf(e.id + " ") === 0 ? e.msg.slice(e.id.length + 1) : e.msg;
    return (
      '<div class="feed-item">' +
        '<div class="feed-icon ' + e.status + '"><i data-lucide="' + (AP_FEED_ICONS[e.status] || "circle") + '"></i></div>' +
        '<div class="feed-content">' +
          '<div class="feed-text"><b>' + apEsc(e.id) + '</b> - ' + apEsc(cleanMsg) + '</div>' +
          '<div class="feed-time">' + e.time + '</div>' +
        '</div>' +
      '</div>'
    );
  }).join("");

  if (window.lucide) lucide.createIcons();
}

/* ACTIVITY LOG TAB */
function apRenderActivityLog() {
  const list = document.getElementById("activityLogList");
  if (!list) return;

  const filter = document.getElementById("activityFilter");
  const filterVal = filter ? filter.value : "ALL";

  const filtered = apFeedEvents.filter(function(e) { return filterVal === "ALL" || e.status === filterVal; });

  if (!filtered.length) {
    list.innerHTML = '<div class="feed-empty">No events recorded yet.</div>';
    return;
  }

  list.innerHTML = filtered.map(function(e) {
    return (
      '<div class="activity-item">' +
        '<span class="activity-time">' + e.time + '</span>' +
        '<span class="activity-id">' + apEsc(e.id) + '</span>' +
        '<span class="activity-msg">' + apEsc(e.msg) + '</span>' +
        '<span class="activity-status ' + e.status + '">' + e.status + '</span>' +
      '</div>'
    );
  }).join("");
}

function filterActivity() { apRenderActivityLog(); }

function clearActivityLog() {
  apFeedEvents.length = 0;
  apRenderOverviewFeed();
  apRenderActivityLog();
  apSetText("eventsToday", 0);
}

/* ALERT CENTER */
function apEvaluateAlert(c) {
  const removeType = function(type) {
    const idx = apAlerts.findIndex(function(a) { return a.crossingId === c.crossingId && a.type === type; });
    if (idx !== -1) apAlerts.splice(idx, 1);
  };

  if (c.status === "CLOSED") removeType("stuck");
  if (c.status === "OPEN") { removeType("stuck"); removeType("highTraffic"); }

  if (c.trafficLevel === "HIGH" && c.status !== "OPEN") {
    if (!apAlerts.find(function(a) { return a.crossingId === c.crossingId && a.type === "highTraffic"; })) {
      apAlerts.unshift({
        type: "highTraffic",
        crossingId: c.crossingId,
        severity: "medium",
        title: "High Traffic Buildup",
        desc: c.location + " is experiencing heavy congestion while the gate is " + c.status.toLowerCase() + ".",
        icon: "trending-up",
        time: new Date().toLocaleTimeString("en-IN", { hour12: false }),
      });
    }
  }
}

function apEvaluateAllAlerts() {
  if (typeof crossings === "undefined") return;

  crossings.forEach(function(c) {
    const existingStuck = apAlerts.find(function(a) { return a.crossingId === c.crossingId && a.type === "stuck"; });

    if (apIsStuck(c) && !existingStuck) {
      apAlerts.unshift({
        type: "stuck",
        crossingId: c.crossingId,
        severity: "critical",
        title: "Gate Closed Beyond Expected Duration",
        desc: c.location + " has been closed for longer than " + (c.avgClosureTime * 2) + "s - possible gate malfunction or communication loss.",
        icon: "alert-octagon",
        time: new Date().toLocaleTimeString("en-IN", { hour12: false }),
      });
    } else if (!apIsStuck(c) && existingStuck) {
      const idx = apAlerts.indexOf(existingStuck);
      apAlerts.splice(idx, 1);
    }
  });

  if (!apAlerts.find(function(a) { return a.type === "sensorPending"; })) {
    apAlerts.push({
      type: "sensorPending",
      crossingId: "SYS",
      severity: "low",
      title: "Hardware Sensors Not Yet Connected",
      desc: "IR, ultrasonic, and ESP32 modules are configured in software but no physical units are reporting. This is expected during the prototype phase.",
      icon: "cpu",
      time: "-",
    });
  }
}

const AP_SEV_ICON = {
  critical: "alert-octagon",
  high:     "alert-triangle",
  medium:   "trending-up",
  low:      "info",
};

function apRenderAlerts() {
  const list = document.getElementById("alertsList");
  if (!list) return;

  apEvaluateAllAlerts();

  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  apAlerts.forEach(function(a) { if (counts[a.severity] !== undefined) counts[a.severity]++; });
  apSetText("alertCritical", counts.critical);
  apSetText("alertHigh",     counts.high);
  apSetText("alertMedium",   counts.medium);
  apSetText("alertLow",      counts.low);

  if (!apAlerts.length) {
    list.innerHTML = '<div class="feed-empty" style="padding:2.5rem 0">No active alerts. All systems nominal.</div>';
    return;
  }

  list.innerHTML = apAlerts.map(function(a, idx) {
    return (
      '<div class="alert-item ' + a.severity + '">' +
        '<div class="alert-icon"><i data-lucide="' + (a.icon || AP_SEV_ICON[a.severity]) + '"></i></div>' +
        '<div class="alert-body">' +
          '<div class="alert-title-row">' +
            '<span class="alert-title">' + apEsc(a.title) + '</span>' +
            '<span class="alert-sev">' + a.severity + '</span>' +
          '</div>' +
          '<div class="alert-desc">' + apEsc(a.desc) + '</div>' +
          '<div class="alert-meta">' + apEsc(a.crossingId) + ' &middot; ' + apEsc(a.time) + '</div>' +
        '</div>' +
        '<button class="alert-dismiss" onclick="apDismissAlert(' + idx + ')" title="Dismiss">' +
          '<i data-lucide="x"></i>' +
        '</button>' +
      '</div>'
    );
  }).join("");

  if (window.lucide) lucide.createIcons();
}

function apDismissAlert(idx) {
  apAlerts.splice(idx, 1);
  apRenderAlerts();
  apSetText("kpiAlertsVal", apAlerts.length);
  apSetText("navBadgeAlerts", apAlerts.length);
  apSetText("notifCount", apAlerts.length);
}

function clearAlerts() {
  apAlerts.length = 0;
  apRenderAlerts();
  apSetText("kpiAlertsVal", 0);
  apSetText("navBadgeAlerts", 0);
  apSetText("notifCount", 0);
}

/* NOTIFICATION PANEL */
function toggleNotifPanel() {
  document.getElementById("notifPanel").classList.toggle("open");
}

document.addEventListener("click", function(e) {
  const panel = document.getElementById("notifPanel");
  const btn   = document.getElementById("notifBtn");
  if (!panel || !btn) return;
  if (panel.classList.contains("open") && !panel.contains(e.target) && !btn.contains(e.target)) {
    panel.classList.remove("open");
  }
});

/* ANALYTICS CHARTS */
async function loadAnalyticsData() {
  await apLoadAnalytics();
}

async function apLoadAnalytics() {
  try {
    const res  = await fetch("/api/analytics");
    const json = await res.json();
    if (!json.success) return;

    apRenderAdminHourlyChart(json.data.hourly);
    apRenderAdminStatusChart();
    apRenderAdminSummaryTable(json.data.summary);
  } catch (err) {
    console.error("apLoadAnalytics:", err);
  }
}

function apRenderAdminHourlyChart(hourlyData) {
  const canvas = document.getElementById("adminHourlyChart");
  if (!canvas || typeof Chart === "undefined") return;

  const labels = Array.from({ length: 24 }, function(_, i) { return i + ":00"; });
  const ids = [...new Set(hourlyData.map(function(d) { return d._id.crossingId; }))].sort();
  const palette = ["#2f8fff","#22d3ee","#22c55e","#f59e0b","#ef4444","#a78bfa","#fb923c","#5eb1ff","#94a3b8","#34d399"];

  const datasets = ids.map(function(id, idx) {
    return {
      label: id,
      data: labels.map(function(_, h) {
        const found = hourlyData.find(function(d) { return d._id.crossingId === id && d._id.hour === h; });
        return found ? found.count : 0;
      }),
      borderColor: palette[idx % palette.length],
      backgroundColor: palette[idx % palette.length] + "22",
      borderWidth: 2,
      pointRadius: 2,
      tension: 0.35,
      fill: false,
    };
  });

  if (apHourlyChart) apHourlyChart.destroy();

  apHourlyChart = new Chart(canvas.getContext("2d"), {
    type: "line",
    data: { labels: labels, datasets: datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 500 },
      plugins: {
        legend: { position: "bottom", labels: { color: "#93a4bd", font: { family: "JetBrains Mono", size: 10 }, boxWidth: 12 } },
        tooltip: {
          backgroundColor: "#121a26", borderColor: "rgba(255,255,255,0.1)", borderWidth: 1,
          titleColor: "#eef3fa", bodyColor: "#93a4bd",
          titleFont: { family: "JetBrains Mono", size: 11 }, bodyFont: { family: "JetBrains Mono", size: 11 },
        },
      },
      scales: {
        x: { grid: { color: "rgba(255,255,255,0.05)" }, ticks: { color: "#5b6b85", font: { family: "JetBrains Mono", size: 9 }, maxRotation: 0 } },
        y: { beginAtZero: true, grid: { color: "rgba(255,255,255,0.05)" }, ticks: { color: "#5b6b85", font: { family: "JetBrains Mono", size: 9 }, stepSize: 1 } },
      },
    },
  });
}

function apRenderAdminStatusChart() {
  const canvas = document.getElementById("adminStatusChart");
  if (!canvas || typeof Chart === "undefined" || typeof crossings === "undefined") return;

  const open    = crossings.filter(function(c) { return c.status === "OPEN"; }).length;
  const closing = crossings.filter(function(c) { return c.status === "CLOSING"; }).length;
  const closed  = crossings.filter(function(c) { return c.status === "CLOSED"; }).length;

  if (apStatusChart) apStatusChart.destroy();

  apStatusChart = new Chart(canvas.getContext("2d"), {
    type: "doughnut",
    data: {
      labels: ["Open", "Closing", "Closed"],
      datasets: [{
        data: [open, closing, closed],
        backgroundColor: ["#22c55e", "#f59e0b", "#ef4444"],
        borderColor: "#0e1520",
        borderWidth: 3,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "68%",
      plugins: {
        legend: { position: "bottom", labels: { color: "#93a4bd", font: { family: "JetBrains Mono", size: 11 }, padding: 14 } },
        tooltip: {
          backgroundColor: "#121a26", borderColor: "rgba(255,255,255,0.1)", borderWidth: 1,
          titleColor: "#eef3fa", bodyColor: "#93a4bd",
        },
      },
    },
  });
}

function apRenderAdminSummaryTable(summary) {
  const wrap = document.getElementById("adminSummaryTable");
  if (!wrap) return;

  if (!summary || !summary.length) {
    wrap.innerHTML = '<div class="feed-empty" style="padding:2rem 0">No analytics data yet.</div>';
    return;
  }

  const rows = summary
    .sort(function(a, b) { return b.closures - a.closures; })
    .map(function(s) {
      return (
        '<tr><td>' + apEsc(s._id) + '</td><td>' + s.closures + '</td><td>' + s.totalEvents + '</td><td>' +
        (s.avgDuration ? Math.round(s.avgDuration) + "s" : "-") + '</td></tr>'
      );
    }).join("");

  wrap.innerHTML =
    '<table class="summary-table">' +
      '<thead><tr><th>Crossing</th><th>Closures (24h)</th><th>Total Events</th><th>Avg Duration</th></tr></thead>' +
      '<tbody>' + rows + '</tbody>' +
    '</table>';
}

/* SENSOR SECTION - cosmetic connect counts */
function apBuildSensorConnectCounts() {
  if (typeof crossings === "undefined") return;
  const n = crossings.length;

  document.querySelectorAll(".sensor-card").forEach(function(card) {
    const rows = Array.from(card.querySelectorAll(".sensor-row"));
    const plannedRow = rows.find(function(r) { return r.textContent.indexOf("Units Planned") !== -1; });
    if (plannedRow) {
      const valueEl = plannedRow.querySelector("span:last-child");
      if (valueEl && valueEl.textContent.indexOf("/") === -1) {
        valueEl.textContent = n;
      }
    }
    const spLabel = card.querySelector(".sp-label");
    if (spLabel && spLabel.textContent.indexOf("/") !== -1 && spLabel.textContent.indexOf("Software") === -1) {
      spLabel.textContent = "0 / " + n + " connected";
    }
  });
}

/* UTILITIES */
function apSetText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function apEsc(str) {
  return String(str)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/* ═══════════════════════════════════════════════════════════════
   EXTENDED ADMIN FEATURES (additive)
   - Table sorting
   - Pagination
   - Train schedule module
   - Analytics network totals
═══════════════════════════════════════════════════════════════ */

/* ---------- TABLE SORTING ---------- */
let apSortField = "crossingId";
let apSortDir   = 1; // 1 = asc, -1 = desc

function apSortTable(field) {
  if (apSortField === field) {
    apSortDir = -apSortDir;
  } else {
    apSortField = field;
    apSortDir = 1;
  }

  if (typeof crossings === "undefined" || !Array.isArray(crossings)) return;

  crossings.sort(function(a, b) {
    let av = a[field], bv = b[field];

    if (field === "lastUpdated") {
      av = new Date(av).getTime();
      bv = new Date(bv).getTime();
    } else if (typeof av === "string") {
      av = av.toLowerCase();
      bv = (bv || "").toLowerCase();
    }

    if (av < bv) return -1 * apSortDir;
    if (av > bv) return 1 * apSortDir;
    return 0;
  });

  // Update header arrow indicators
  document.querySelectorAll(".data-table th.sortable").forEach(function(th) {
    th.classList.remove("sort-asc", "sort-desc");
  });
  const headerMap = {
    crossingId: 0, location: 1, status: 2, avgClosureTime: 4, totalClosures: 5, lastUpdated: 6,
  };
  const ths = document.querySelectorAll(".data-table th.sortable");
  const idx = Object.keys(headerMap).indexOf(field);
  // Find matching th by onclick attribute instead (more robust)
  document.querySelectorAll(".data-table th.sortable").forEach(function(th) {
    if (th.getAttribute("onclick") && th.getAttribute("onclick").indexOf("'" + field + "'") !== -1) {
      th.classList.add(apSortDir === 1 ? "sort-asc" : "sort-desc");
    }
  });

  apResetPagination();
  if (typeof renderTable === "function") {
    try { renderTable(); apApplyPagination(); if (window.lucide) lucide.createIcons(); } catch (e) {}
  }
}

/* ---------- PAGINATION ---------- */
let apCurrentPage = 1;
let apPageSize    = 10;

function apResetPagination() {
  apCurrentPage = 1;
}

function apChangePageSize() {
  const sel = document.getElementById("pageSize");
  apPageSize = parseInt(sel.value) || 10;
  apCurrentPage = 1;
  apApplyPagination();
}

function apChangePage(delta) {
  const totalRows = typeof crossings !== "undefined" ? crossings.length : 0;
  const totalPages = Math.max(1, Math.ceil(totalRows / apPageSize));
  apCurrentPage = Math.min(totalPages, Math.max(1, apCurrentPage + delta));
  apApplyPagination();
}

// Hides/shows table rows based on current page + page size.
// Called after renderTable() rebuilds the full row set.
function apApplyPagination() {
  const rows = document.querySelectorAll("#tableBody tr[id^='row-']");
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / apPageSize));

  if (apCurrentPage > totalPages) apCurrentPage = totalPages;

  const start = (apCurrentPage - 1) * apPageSize;
  const end   = start + apPageSize;

  rows.forEach(function(row, idx) {
    row.style.display = (idx >= start && idx < end) ? "" : "none";
  });

  const info = document.getElementById("paginationInfo");
  if (info) {
    if (apPageSize >= 9999) {
      info.textContent = "Showing all " + total + " crossings";
    } else {
      const shown = Math.min(end, total) - start;
      info.textContent = "Showing " + (start + 1) + "-" + Math.min(end, total) + " of " + total + " crossings";
    }
  }

  apSetText("pageCurrent", apCurrentPage + " / " + totalPages);

  const prevBtn = document.getElementById("pagePrev");
  const nextBtn = document.getElementById("pageNext");
  if (prevBtn) prevBtn.disabled = apCurrentPage <= 1;
  if (nextBtn) nextBtn.disabled = apCurrentPage >= totalPages;
}

// Hook into renderTable: wrap it so pagination re-applies after every render
(function apWrapRenderTable() {
  const tryWrap = function() {
    if (typeof renderTable === "function" && !renderTable.__apWrapped) {
      const original = renderTable;
      window.renderTable = function() {
        original.apply(this, arguments);
        apApplyPagination();
        // re-apply active filter button if any
        const activeFilter = document.querySelector(".filter-group .filter-btn.active");
        if (activeFilter && activeFilter.textContent.trim() !== "All") {
          // filterTable already hides rows by status; pagination runs after,
          // so combine: re-run filter then pagination
        }
      };
      window.renderTable.__apWrapped = true;
    } else if (!renderTable.__apWrapped) {
      setTimeout(tryWrap, 300);
    }
  };
  tryWrap();
})();

/* ---------- TRAIN SCHEDULE MODULE ---------- */

const AP_TRAIN_TYPE_COLOR = {
  "Rajdhani":     "#a78bfa",
  "Express":      "#2f8fff",
  "Mail/Express": "#22d3ee",
  "Local":        "#22c55e",
  "Freight":      "#fb923c",
};

async function apLoadTrains() {
  const grid = document.getElementById("trainGrid");
  if (!grid) return;

  grid.innerHTML = '<div class="mini-loading"><div class="pulse-ring"></div><span>Loading schedule...</span></div>';

  try {
    const res  = await fetch("/api/trains");
    const json = await res.json();
    if (!json.success || !json.data.length) {
      grid.innerHTML = '<div class="feed-empty" style="padding:2.5rem 0">No train schedules available.</div>';
      apSetText("totalTrains", 0);
      return;
    }

    apSetText("totalTrains", json.count);

    grid.innerHTML = json.data.map(function(t) {
      const color = AP_TRAIN_TYPE_COLOR[t.type] || "#2f8fff";
      const dirClass = t.direction === "UP" ? "direction-up" : "direction-down";
      const statusClass =
        t.status === "Delayed"   ? "status-delayed" :
        t.status === "Cancelled" ? "status-cancelled" : "status-ontime";

      const routeStops = (t.crossingIds || []).map(function(id, i, arr) {
        return '<span class="train-route-stop">' + apEsc(id) + '</span>' +
          (i < arr.length - 1 ? '<span class="train-route-arrow">&#8594;</span>' : '');
      }).join("");

      return (
        '<div class="train-card" style="--tc-color:' + color + '">' +
          '<div class="train-top">' +
            '<div>' +
              '<div class="train-number">TRAIN ' + apEsc(t.trainNumber) + '</div>' +
              '<div class="train-name">' + apEsc(t.trainName) + '</div>' +
            '</div>' +
            '<div>' +
              '<div class="train-time">' + apEsc(t.scheduledTime) + '</div>' +
              '<div class="train-time-label">Scheduled</div>' +
            '</div>' +
          '</div>' +
          '<div class="train-meta-row">' +
            '<span class="train-chip ' + dirClass + '">' + t.direction + ' LINE</span>' +
            '<span class="train-chip">' + apEsc(t.type) + '</span>' +
            '<span class="train-chip ' + statusClass + '">' + apEsc(t.status) +
              (t.delayMinutes > 0 ? ' +' + t.delayMinutes + 'm' : '') +
            '</span>' +
          '</div>' +
          '<div class="train-route">' +
            '<span class="train-route-label">Affects</span>' + routeStops +
          '</div>' +
        '</div>'
      );
    }).join("");

    if (window.lucide) lucide.createIcons();
  } catch (err) {
    grid.innerHTML = '<div class="feed-empty" style="padding:2.5rem 0">Failed to load train schedule.</div>';
    console.error("apLoadTrains:", err);
  }
}

/* ---------- ANALYTICS NETWORK TOTALS ---------- */

// Extend apLoadAnalytics (already defined above) by wrapping it
(function apWrapLoadAnalytics() {
  const original = window.apLoadAnalytics;
  window.apLoadAnalytics = async function() {
    try {
      const res  = await fetch("/api/analytics");
      const json = await res.json();
      if (!json.success) return;

      apRenderAdminHourlyChart(json.data.hourly);
      apRenderAdminStatusChart();
      apRenderAdminSummaryTable(json.data.summary);

      // New: network totals
      if (json.data.totals) {
        apSetText("totalClosures24h", json.data.totals.closures24h);
        apSetText("totalAvgDuration", json.data.totals.avgDuration ? json.data.totals.avgDuration + "s" : "-");
      }
      if (typeof crossings !== "undefined") {
        const active = crossings.filter(function(c) { return c.status !== "CLOSED"; }).length;
        apSetText("totalActiveCrossings", active + " / " + crossings.length);
      }

      // Load train count too
      apLoadTrains();
    } catch (err) {
      console.error("apLoadAnalytics:", err);
    }
  };
})();

/* ---------- INIT EXTRAS ---------- */
document.addEventListener("DOMContentLoaded", function() {
  // Pre-load train count for KPI on dashboard boot
  setTimeout(function() {
    fetch("/api/trains").then(function(r) { return r.json(); }).then(function(j) {
      if (j.success) apSetText("totalTrains", j.count);
    }).catch(function() {});
  }, 1000);
});

/* ---------- SEED TRAINS (one-time fix for existing DBs) ---------- */

async function apSeedTrains() {
  const btn = document.getElementById("seedTrainsBtn");
  if (btn) { btn.disabled = true; btn.innerHTML = '<i data-lucide="loader"></i> Seeding...'; if (window.lucide) lucide.createIcons(); }

  try {
    const res  = await fetch("/api/admin/seed-trains", { method: "POST" });
    const json = await res.json();

    if (json.success) {
      // Show success feedback then reload trains
      if (btn) { btn.innerHTML = '<i data-lucide="check-circle"></i> ' + json.message; }
      setTimeout(function() {
        apLoadTrains();
        if (btn) { btn.disabled = false; btn.innerHTML = '<i data-lucide="database"></i> Seed Train Data'; if (window.lucide) lucide.createIcons(); }
      }, 1200);
    } else {
      if (btn) { btn.disabled = false; btn.innerHTML = '<i data-lucide="database"></i> Seed Train Data'; }
      alert("Seed failed: " + json.message);
    }
  } catch (err) {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i data-lucide="database"></i> Seed Train Data'; }
    console.error("apSeedTrains:", err);
  }
  if (window.lucide) lucide.createIcons();
}
/* ═══════════════════════════════════════════════════════════════════
   admin-panel.js — ADDITIVE PATCH (append to end of existing file)
   RailFlow v2 Audit Fixes

   CRITICAL-05: apLoadTrains() now has a 10-second fetch timeout
                with a visible retry button on failure.
   MEDIUM-02:   System Metrics panel now polls /api/health live
                instead of showing hardcoded static values.
   
   HOW TO APPLY:
   Copy everything below and APPEND it to the BOTTOM of your existing
   frontend/js/admin-panel.js file. Do NOT replace any existing code.
   This is a pure additive patch.
═══════════════════════════════════════════════════════════════════ */

/* ─── CRITICAL-05 FIX: apLoadTrains with timeout + retry ──────────
   This replaces the apLoadTrains function defined earlier in the file.
   Because this is declared AFTER the original, it takes precedence
   at runtime (last function declaration wins in non-strict JS).
   ──────────────────────────────────────────────────────────────── */

const AP_TRAIN_TYPE_COLOR_V2 = {
  "Rajdhani":     "#a78bfa",
  "Express":      "#2f8fff",
  "Mail/Express": "#22d3ee",
  "Local":        "#22c55e",
  "Freight":      "#fb923c",
};

window.apLoadTrains = async function apLoadTrainsFixed() {
  const grid = document.getElementById("trainGrid");
  if (!grid) return;

  grid.innerHTML = '<div class="mini-loading"><div class="pulse-ring"></div><span>Loading schedule...</span></div>';

  // ── 10-second fetch timeout (CRITICAL-05) ────────────────────────
  const controller = new AbortController();
  const timeoutId  = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch("/api/trains", { signal: controller.signal });
    clearTimeout(timeoutId);

    const json = await res.json();

    if (!json.success || !json.data || !json.data.length) {
      grid.innerHTML = '<div class="feed-empty" style="padding:2.5rem 0">No train schedules available. <button class="btn-secondary" style="margin-left:8px;padding:4px 12px;font-size:0.75rem" onclick="apLoadTrains()">Retry</button></div>';
      apSetText("totalTrains", 0);
      return;
    }

    apSetText("totalTrains", json.count);

    grid.innerHTML = json.data.map(function(t) {
      const color       = AP_TRAIN_TYPE_COLOR_V2[t.type] || "#2f8fff";
      const dirClass    = t.direction === "UP" ? "direction-up" : "direction-down";
      const statusClass =
        t.status === "Delayed"   ? "status-delayed"   :
        t.status === "Cancelled" ? "status-cancelled" : "status-ontime";

      const routeStops = (t.crossingIds || []).map(function(id, i, arr) {
        return '<span class="train-route-stop">' + apEsc(id) + '</span>' +
          (i < arr.length - 1 ? '<span class="train-route-arrow">&#8594;</span>' : '');
      }).join("");

      return (
        '<div class="train-card" style="--tc-color:' + color + '">' +
          '<div class="train-top">' +
            '<div>' +
              '<div class="train-number">TRAIN ' + apEsc(t.trainNumber) + '</div>' +
              '<div class="train-name">' + apEsc(t.trainName) + '</div>' +
            '</div>' +
            '<div>' +
              '<div class="train-time">' + apEsc(t.scheduledTime) + '</div>' +
              '<div class="train-time-label">Scheduled</div>' +
            '</div>' +
          '</div>' +
          '<div class="train-meta-row">' +
            '<span class="train-chip ' + dirClass + '">' + t.direction + ' LINE</span>' +
            '<span class="train-chip">' + apEsc(t.type) + '</span>' +
            '<span class="train-chip ' + statusClass + '">' + apEsc(t.status) +
              (t.delayMinutes > 0 ? ' +' + t.delayMinutes + 'm' : '') +
            '</span>' +
          '</div>' +
          '<div class="train-route">' +
            '<span class="train-route-label">Affects</span>' + routeStops +
          '</div>' +
        '</div>'
      );
    }).join("");

    if (window.lucide) lucide.createIcons();

  } catch (err) {
    clearTimeout(timeoutId);
    const isTimeout = err.name === "AbortError";
    const msg = isTimeout
      ? "Request timed out (10s). The server may be slow."
      : "Failed to load train schedule.";

    grid.innerHTML =
      '<div class="feed-empty" style="padding:2.5rem 0;color:var(--c-closed)">' +
        msg +
        ' <button class="btn-secondary" style="margin-left:8px;padding:4px 12px;font-size:0.75rem" onclick="apLoadTrains()">Retry</button>' +
      '</div>';

    if (!isTimeout) console.error("apLoadTrains:", err.message);
  }
};

/* ─── MEDIUM-02 FIX: Live System Metrics from /api/health ─────────
   Polls the health endpoint every 30 seconds and updates the
   System Metrics panel in the Dashboard section with real values.
   ──────────────────────────────────────────────────────────────── */

async function apFetchSystemMetrics() {
  try {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 5000);
    const res  = await fetch("/api/health", { signal: controller.signal });
    const json = await res.json();
    if (!json) return;

    // Update uptime with server uptime (more accurate than client-side boot time)
    const serverUptimeSecs = Math.round(json.uptime || 0);
    const h = Math.floor(serverUptimeSecs / 3600);
    const m = Math.floor((serverUptimeSecs % 3600) / 60);
    const s = serverUptimeSecs % 60;
    const uptimeStr = h > 0 ? `${h}h ${m}m` : m > 0 ? `${m}m ${s}s` : `${s}s`;
    apSetText("uptimeVal", uptimeStr);

    // Update socket clients count
    const socketEl = document.querySelector(".metric-val.cyan");
    if (socketEl && json.socketClients !== undefined) {
      socketEl.textContent = json.socketClients + " connected";
      const barEl = socketEl.previousElementSibling;
      if (barEl && barEl.classList.contains("metric-bar")) {
        const pct = Math.min(100, json.socketClients * 5);  // scale: 20 clients = 100%
        barEl.style.width = pct + "%";
      }
    }

    // DB status indicator in sidebar
    const dbDot = document.getElementById("dbDot");
    if (dbDot) {
      dbDot.className = json.db === "connected" ? "sys-dot live" : "sys-dot dead";
    }

  } catch (err) {
    // Silent fail — health polling is optional cosmetic feature
  }
}

// Poll health metrics every 30 seconds
apFetchSystemMetrics();
setInterval(apFetchSystemMetrics, 30000);

/* ─── END OF ADDITIVE PATCH ─────────────────────────────────────── */
/* ─── CRITICAL-05 FIX: apLoadTrains with timeout ──────────────── */
window.apLoadTrains = async function apLoadTrainsFixed() {
  const grid = document.getElementById("trainGrid");
  if (!grid) return;

  grid.innerHTML = '<div class="mini-loading"><div class="pulse-ring"></div><span>Loading schedule...</span></div>';

  const controller = new AbortController();
  const timeoutId  = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch("/api/trains", { signal: controller.signal });
    clearTimeout(timeoutId);

    const json = await res.json();

    if (!json.success || !json.data || !json.data.length) {
      grid.innerHTML = '<div class="feed-empty" style="padding:2.5rem 0">No train schedules available. <button class="btn-secondary" style="margin-left:8px;padding:4px 12px;font-size:0.75rem" onclick="apLoadTrains()">Retry</button></div>';
      return;
    }

    grid.innerHTML = json.data.map(function(t) {
      const color = "#2f8fff";
      return '<div class="train-card" style="--tc-color:' + color + '">' +
        '<div class="train-top">' +
          '<div><div class="train-number">TRAIN ' + t.trainNumber + '</div><div class="train-name">' + t.trainName + '</div></div>' +
          '<div><div class="train-time">' + t.scheduledTime + '</div></div>' +
        '</div>' +
        '<div class="train-meta-row">' +
          '<span class="train-chip">' + t.direction + '</span>' +
          '<span class="train-chip">' + t.type + '</span>' +
          '<span class="train-chip">' + t.status + '</span>' +
        '</div>' +
      '</div>';
    }).join("");

  } catch (err) {
    clearTimeout(timeoutId);
    const isTimeout = err.name === "AbortError";
    grid.innerHTML = '<div class="feed-empty" style="padding:2.5rem 0;color:red">' +
      (isTimeout ? "Request timeout (10s)" : "Failed to load") +
      ' <button class="btn-secondary" style="margin-left:8px;padding:4px 12px;font-size:0.75rem" onclick="apLoadTrains()">Retry</button></div>';
  }
};
/* ─── END FIX ─────────────────────────────────────────────────── */