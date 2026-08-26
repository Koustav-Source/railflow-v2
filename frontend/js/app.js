// frontend/js/app.js — RailFlow v2 Main Dashboard Logic

/* STATE */
const crossingsMap = {};
const countdownMap = {};
const logEntries   = [];
let   notifEnabled = false;
let   leafletMap   = null;
const mapMarkers   = {};
let   hourlyChart  = null;
const MAX_LOG      = 100;

/* SOCKET.IO */
const socket = io();

socket.on("connect", () => {
  setBadge(true);
  addLog("SYSTEM", "Real-time connection established", "SYS");
});

socket.on("disconnect", () => {
  setBadge(false);
  addLog("SYSTEM", "Connection lost - reconnecting...", "SYS");
});

socket.on("crossing:update", (c) => {
  const prev = crossingsMap[c.crossingId];
  crossingsMap[c.crossingId] = c;
  renderCard(c);
  updateMapMarker(c);
  updateStats();
  addLog(c.crossingId, "Status changed to " + c.status, c.status);
  if (c.status === "CLOSED" && c.estimatedTimeToOpen > 0) countdownMap[c.crossingId] = c.estimatedTimeToOpen;
  if (c.status === "OPEN") delete countdownMap[c.crossingId];
  if (notifEnabled && c.status === "CLOSED") {
    showToast(c.crossingId, "Gate CLOSED at " + c.location, "CLOSED");
    sendBrowserNotif(c);
  }
  if (notifEnabled && c.status === "OPEN" && prev && prev.status === "CLOSED") {
    showToast(c.crossingId, "Gate OPEN at " + c.location, "OPEN");
  }
});

/* INITIAL FETCH */
async function fetchAll() {
  try {
    const res  = await fetch("/api/crossings");
    const json = await res.json();
    if (!json.success) throw new Error("API error");
    const loading = document.getElementById("loadingState");
    if (loading) loading.remove();
    json.data.forEach((c) => {
      crossingsMap[c.crossingId] = c;
      renderCard(c);
      if (c.status !== "OPEN" && c.estimatedTimeToOpen > 0) countdownMap[c.crossingId] = c.estimatedTimeToOpen;
    });
    updateStats();
    fetchAnalytics();
  } catch (err) {
    const el = document.getElementById("loadingState");
    if (el) el.innerHTML = "Failed to load data. Is the backend running?";
  }
}
fetchAll();

/* RENDER CARD */
function renderCard(c) {
  const grid  = document.getElementById("cardsGrid");
  const domId = "card-" + c.crossingId;
  let   card  = document.getElementById(domId);
  const stripeColor = c.status === "OPEN" ? "var(--open)" : c.status === "CLOSING" ? "var(--closing)" : "var(--closed)";
  const cdSecs = countdownMap[c.crossingId];
  const etoDisplay = cdSecs != null
    ? '<span class="countdown">' + fmtSecs(cdSecs) + "</span>"
    : '<span class="eto-val">' + fmtETO(c.estimatedTimeToOpen, c.status) + "</span>";

  const html =
    '<div class="card-top">' +
      '<span class="card-id">' + esc(c.crossingId) + "</span>" +
      '<div class="status-badge"><span class="pip"></span>' + c.status + "</div>" +
    "</div>" +
    '<div class="card-location">' + esc(c.location) + "</div>" +
    '<div class="card-data">' +
      '<div class="drow"><span class="dk">Est. Open In</span><span class="dv" id="eto-' + c.crossingId + '">' + etoDisplay + "</span></div>" +
      '<div class="drow"><span class="dk">Avg Closure</span><span class="dv">' + c.avgClosureTime + "s</span></div>" +
      '<div class="drow"><span class="dk">Traffic</span><span class="dv"><span class="chip ' + c.trafficLevel + '">' + c.trafficLevel + "</span></span></div>" +
      '<div class="drow"><span class="dk">Total Closures</span><span class="dv">' + (c.totalClosures || 0) + "</span></div>" +
      '<div class="drow"><span class="dk">Last Update</span><span class="dv">' + fmtTime(c.lastUpdated) + "</span></div>" +
    "</div>" +
    '<div class="eto-bar-wrap"><div class="eto-bar-track">' +
      '<div class="eto-bar-fill" id="bar-' + c.crossingId + '" style="width:' + etoBarPct(c) + '%"></div>' +
    "</div></div>";

  if (!card) {
    card = document.createElement("div");
    card.id = domId;
    card.className = "crossing-card " + c.status;
    card.style.setProperty("--stripe-color", stripeColor);
    card.innerHTML = html;
    grid.appendChild(card);
  } else {
    card.className = "crossing-card " + c.status;
    card.style.setProperty("--stripe-color", stripeColor);
    card.innerHTML = html;
    card.classList.remove("flash");
    void card.offsetWidth;
    card.classList.add("flash");
  }
}

function etoBarPct(c) {
  if (c.status === "OPEN" || !c.estimatedTimeToOpen || !c.avgClosureTime) return 0;
  return Math.min(100, Math.round((c.estimatedTimeToOpen / c.avgClosureTime) * 100));
}

/* ETO COUNTDOWN — ticks every second */
setInterval(() => {
  Object.keys(countdownMap).forEach((id) => {
    if (countdownMap[id] > 0) countdownMap[id]--;
    const etoEl = document.getElementById("eto-" + id);
    const barEl = document.getElementById("bar-" + id);
    const c = crossingsMap[id];
    if (etoEl && c && c.status !== "OPEN") {
      const secs = countdownMap[id];
      etoEl.innerHTML = '<span class="countdown">' + fmtSecs(secs) + "</span>";
      if (barEl && c.avgClosureTime) {
        barEl.style.width = Math.max(0, Math.round((secs / c.avgClosureTime) * 100)) + "%";
      }
    }
  });
}, 1000);

/* STATS BAR */
function updateStats() {
  const all    = Object.values(crossingsMap);
  const open   = all.filter(c => c.status === "OPEN").length;
  const closing= all.filter(c => c.status === "CLOSING").length;
  const closed = all.filter(c => c.status === "CLOSED").length;
  const nonOpen= all.filter(c => c.status !== "OPEN" && c.estimatedTimeToOpen > 0);
  const avgETO = nonOpen.length ? Math.round(nonOpen.reduce((a,c) => a + c.estimatedTimeToOpen, 0) / nonOpen.length) : 0;
  setText("stTotal", all.length);
  setText("stOpen", open);
  setText("stClosing", closing);
  setText("stClosed", closed);
  setText("stAvgETO", avgETO > 0 ? fmtSecs(avgETO) : "-");
}

/* MAP */
function initMap() {
  if (leafletMap) return;
  leafletMap = L.map("leaflet-map").setView([22.5726, 88.3639], 12);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "© OpenStreetMap contributors", maxZoom: 18,
  }).addTo(leafletMap);
  Object.values(crossingsMap).forEach(c => createMapMarker(c));
}

function markerColor(status) {
  return status === "OPEN" ? "#00e676" : status === "CLOSING" ? "#ffca28" : "#ef5350";
}

function popupHtml(c) {
  const color = markerColor(c.status);
  return (
    '<div style="font-family:monospace;font-size:12px;line-height:1.7;min-width:160px">' +
    '<strong>' + esc(c.crossingId) + '</strong><br/>' +
    esc(c.location) + '<br/>' +
    '<span style="color:' + color + ';font-weight:600">' + c.status + '</span><br/>' +
    'ETO: ' + fmtETO(c.estimatedTimeToOpen, c.status) + '<br/>' +
    'Traffic: ' + c.trafficLevel +
    '</div>'
  );
}

function createMapMarker(c) {
  if (!leafletMap) return;
  const marker = L.circleMarker([c.lat, c.lng], {
    radius: 12, fillColor: markerColor(c.status), color: "#0a0c0f",
    weight: 2, opacity: 1, fillOpacity: 0.85,
  }).addTo(leafletMap);
  marker.bindPopup(popupHtml(c));
  mapMarkers[c.crossingId] = marker;
}

function updateMapMarker(c) {
  if (!leafletMap) return;
  if (!mapMarkers[c.crossingId]) { createMapMarker(c); return; }
  mapMarkers[c.crossingId].setStyle({ fillColor: markerColor(c.status) });
  mapMarkers[c.crossingId].setPopupContent(popupHtml(c));
}

/* ANALYTICS */
async function fetchAnalytics() {
  try {
    const res  = await fetch("/api/analytics");
    const json = await res.json();
    if (!json.success) return;
    renderHourlyChart(json.data.hourly);
    renderSummaryTable(json.data.summary);
  } catch (err) { console.error("fetchAnalytics:", err); }
}

function renderHourlyChart(hourlyData) {
  const labels  = Array.from({length:24}, (_,i) => i + ":00");
  const ids     = [...new Set(hourlyData.map(d => d._id.crossingId))].sort();
  const palette = ["#00bcd4","#00e676","#ffca28","#ef5350","#ab47bc"];
  const datasets = ids.map((id, idx) => ({
    label: id,
    data: labels.map((_,h) => {
      const f = hourlyData.find(d => d._id.crossingId === id && d._id.hour === h);
      return f ? f.count : 0;
    }),
    borderColor: palette[idx % palette.length],
    backgroundColor: palette[idx % palette.length] + "22",
    borderWidth: 2, pointRadius: 3, tension: 0.4, fill: true,
  }));
  const ctx = document.getElementById("hourlyChart").getContext("2d");
  if (hourlyChart) hourlyChart.destroy();
  hourlyChart = new Chart(ctx, {
    type: "line",
    data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false, animation: { duration: 600 },
      plugins: {
        legend: { labels: { color: "#7a8a9e", font: { family: "DM Mono, monospace", size: 11 } } },
        tooltip: { backgroundColor:"#141920", borderColor:"#253040", borderWidth:1, titleColor:"#e8edf5", bodyColor:"#7a8a9e" },
      },
      scales: {
        x: { grid: { color:"#1e2a38" }, ticks: { color:"#4a5a6e", font:{family:"DM Mono, monospace",size:10} } },
        y: { beginAtZero:true, grid:{ color:"#1e2a38" }, ticks:{ color:"#4a5a6e", font:{family:"DM Mono, monospace",size:10}, stepSize:1 } },
      },
    },
  });
}

function renderSummaryTable(summary) {
  const wrap = document.getElementById("summaryTable");
  if (!summary || !summary.length) {
    wrap.innerHTML = '<p style="color:var(--t3);font-family:var(--mono);font-size:.75rem;padding:.5rem">No data yet.</p>';
    return;
  }
  const rows = summary.sort((a,b) => b.closures - a.closures).map(s =>
    "<tr><td>" + esc(s._id) + "</td><td>" + s.closures + "</td><td>" + s.totalEvents + "</td><td>" +
    (s.avgDuration ? Math.round(s.avgDuration) + "s" : "-") + "</td></tr>"
  ).join("");
  wrap.innerHTML = '<table class="summary-table"><thead><tr><th>Crossing</th><th>Closures</th><th>Events</th><th>Avg Duration</th></tr></thead><tbody>' + rows + "</tbody></table>";
}

setInterval(fetchAnalytics, 30000);

/* LOG */
function addLog(id, msg, status) {
  logEntries.unshift({ id, msg, status, time: nowStr() });
  if (logEntries.length > MAX_LOG) logEntries.pop();
  renderLog();
}

function renderLog() {
  const list   = document.getElementById("logList");
  const filter = document.getElementById("logFilter") ? document.getElementById("logFilter").value : "ALL";
  const filtered = logEntries.filter(e => filter === "ALL" || e.status === filter);
  if (!filtered.length) { list.innerHTML = '<div class="log-empty">No entries for this filter.</div>'; return; }
  list.innerHTML = filtered.map(e =>
    '<div class="log-entry">' +
    '<span class="lt">' + e.time + '</span>' +
    '<span class="lid">' + esc(e.id) + '</span>' +
    '<span class="lm">' + esc(e.msg) + '</span>' +
    '<span class="ls ' + e.status + '">' + e.status + '</span>' +
    '</div>'
  ).join("");
}

function filterLog() { renderLog(); }

function clearLog() {
  logEntries.length = 0;
  document.getElementById("logList").innerHTML = '<div class="log-empty">No activity recorded yet.</div>';
}

/* SIMULATE BUTTON */
async function manualSimulate() {
  const btn = document.getElementById("simBtn");
  btn.disabled = true; btn.textContent = "Sending...";
  try { await fetch("/api/simulate", { method: "POST" }); } catch (e) {}
  setTimeout(() => { btn.disabled = false; btn.textContent = "\u21BB Simulate"; }, 800);
}

/* NOTIFICATIONS */
async function toggleNotifications() {
  const btn = document.getElementById("notifBtn");
  if (!notifEnabled) {
    const perm = await Notification.requestPermission().catch(() => "denied");
    if (perm === "granted") {
      notifEnabled = true;
      btn.textContent = "\uD83D\uDD14 Alerts On"; btn.classList.add("on");
      showToast("SYSTEM", "Alerts enabled", "SYS");
    } else {
      showToast("SYSTEM", "Notification permission denied", "CLOSED");
    }
  } else {
    notifEnabled = false;
    btn.textContent = "\uD83D\uDD14 Alerts Off"; btn.classList.remove("on");
  }
}

function sendBrowserNotif(c) {
  if (Notification.permission === "granted") {
    new Notification("Gate CLOSED - " + c.crossingId, {
      body: c.location + "\nTraffic: " + c.trafficLevel + " | ETO: " + fmtETO(c.estimatedTimeToOpen, c.status),
    });
  }
}

function showToast(id, msg, status) {
  const container = document.getElementById("toastContainer");
  const toast = document.createElement("div");
  toast.className = "toast " + status;
  toast.innerHTML = '<div><div class="toast-title">' + esc(id) + '</div><div class="toast-sub">' + esc(msg) + '</div></div>';
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = "toast-out .3s ease forwards";
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

/* TAB SWITCHING */
function switchTab(name) {
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  document.querySelectorAll(".tab-pane").forEach(p => p.classList.remove("active"));
  document.querySelectorAll(".mbn-item").forEach(b => b.classList.remove("active"));

  const topTab = document.querySelector('.tab[data-tab="' + name + '"]');
  if (topTab) topTab.classList.add("active");

  const bottomTab = document.querySelector('.mbn-item[data-tab="' + name + '"]');
  if (bottomTab) bottomTab.classList.add("active");

  document.getElementById("tab-" + name).classList.add("active");
  if (name === "map") {
    if (!leafletMap) initMap();
    else setTimeout(() => leafletMap.invalidateSize(), 100);
  }
  if (name === "analytics") fetchAnalytics();
}

/* BADGE + CLOCK */
function setBadge(live) {
  const badge = document.getElementById("connBadge");
  const label = document.getElementById("connLabel");
  badge.className = "conn-badge " + (live ? "live" : "dead");
  label.textContent = live ? "Live" : "Offline";
}

setInterval(() => { setText("clock", new Date().toLocaleTimeString("en-IN", {hour12:false})); }, 1000);
setText("clock", new Date().toLocaleTimeString("en-IN", {hour12:false}));

/* UTILITIES */
function fmtETO(seconds, status) {
  if (status === "OPEN" || !seconds || seconds <= 0) return "-";
  return fmtSecs(seconds);
}
function fmtSecs(s) {
  if (!s || s <= 0) return "0s";
  const m = Math.floor(s/60), r = s%60;
  if (m === 0) return r + "s";
  return r > 0 ? m + "m " + r + "s" : m + "m";
}
function fmtTime(iso) {
  if (!iso) return "-";
  return new Date(iso).toLocaleTimeString("en-IN", {hour12:false});
}
function nowStr() { return new Date().toLocaleTimeString("en-IN", {hour12:false}); }
function setText(id, val) { const el = document.getElementById(id); if (el) el.textContent = val; }
function esc(str) {
  return String(str).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}