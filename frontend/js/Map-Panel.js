// ═══════════════════════════════════════════════════════════════
//  frontend/js/map-panel.js
//  RailFlow v2 — Enterprise Map Panel
//
//  Features:
//    · Dark/satellite tile toggle (CartoDB Dark + OSM)
//    · Custom animated DivIcon pin markers (OPEN/CLOSING/CLOSED)
//    · Marker bounce animation on real-time Socket.io updates
//    · Glassmorphism popup cards
//    · Sliding detail panel on marker click
//    · Live stats bar (open/closing/closed/time)
//    · Floating search (pans + highlights matching crossing)
//    · Filter chips (All / Open / Closing / Closed)
//    · Fit-all button (bounds to all visible markers)
//    · Map counter badge
//    · Fully responsive (mobile-aware)
// ═══════════════════════════════════════════════════════════════

/* ── State ─────────────────────────────────────────────────── */
let rfMap        = null;      // Leaflet map instance
let rfTileLayer  = null;      // Active tile layer
let rfTileMode   = "dark";    // "dark" | "light"
let rfMarkers    = {};        // crossingId → { marker, el, c }
let rfFilter     = "ALL";     // active status filter
let rfSearchTerm = "";        // active search query
let rfSelectedId = null;      // currently open detail panel

/* ── Tile configurations ───────────────────────────────────── */
const RF_TILES = {
  dark: {
    url:   "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    attr:  "© OpenStreetMap contributors © CARTO",
    label: "Dark Mode",
  },
  light: {
    url:   "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attr:  "© OpenStreetMap contributors",
    label: "Standard",
  },
};

/* ── Colour helpers ────────────────────────────────────────── */
function rfStatusColor(status) {
  if (status === "OPEN")    return "#22c55e";
  if (status === "CLOSING") return "#f59e0b";
  return "#ef4444";
}

function rfFmtSecs(s) {
  if (!s || s <= 0) return "—";
  const m = Math.floor(s / 60), r = s % 60;
  return m > 0 ? (m + "m " + r + "s") : (r + "s");
}

function rfFmtTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-IN", { hour12: false });
}

function rfEsc(str) {
  return String(str)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/* ── Map initialisation ────────────────────────────────────── */
function initMap() {
  if (rfMap) return;

  // Centre on West Bengal (covers all 64 crossings)
  rfMap = L.map("leaflet-map", {
    center: [23.5, 88.3],
    zoom: 8,
    zoomControl: true,
    attributionControl: true,
    preferCanvas: true,       // faster rendering for many markers
  });

  // Move zoom control to top-right to avoid search box clash
  rfMap.zoomControl.setPosition("topright");

  // Load dark tile
  rfApplyTile("dark");

  // Render all current crossings
  const all = Object.values(crossingsMap);
  if (all.length > 0) {
    all.forEach(c => rfCreateMarker(c));
    rfMap.fitBounds(rfBoundsFromCrossings(all), { padding: [40, 40], maxZoom: 14 });
  }

  rfUpdateStats();
  rfUpdateCounter();
}

function rfApplyTile(mode) {
  rfTileMode = mode;
  const cfg = RF_TILES[mode];

  if (rfTileLayer) rfMap.removeLayer(rfTileLayer);

  rfTileLayer = L.tileLayer(cfg.url, {
    attribution: cfg.attr,
    maxZoom: 19,
    subdomains: "abcd",
  }).addTo(rfMap);

  const label = document.getElementById("mapTileLabel");
  if (label) label.textContent = cfg.label;
}

function rfBoundsFromCrossings(list) {
  return list.map(c => [c.lat, c.lng]);
}

/* ── Custom DivIcon pin marker ─────────────────────────────── */
function rfMakeIcon(status) {
  const color = rfStatusColor(status);
  const html = (
    '<div class="rf-marker" id="rfm-placeholder">' +
      '<div class="rf-marker-pulse ' + status + '"></div>' +
      '<div class="rf-marker-pin ' + status + '">' +
        '<div class="rf-marker-pin-inner"></div>' +
      '</div>' +
      '<div class="rf-marker-shadow"></div>' +
    '</div>'
  );

  return L.divIcon({
    html: html,
    className: "",
    iconSize:   [28, 36],
    iconAnchor: [14, 36],
    popupAnchor:[0, -38],
  });
}

function rfCreateMarker(c) {
  if (!rfMap) return;

  const marker = L.marker([c.lat, c.lng], {
    icon: rfMakeIcon(c.status),
    title: c.location,
    riseOnHover: true,
  }).addTo(rfMap);

  // Get the actual DOM element Leaflet created
  marker.on("add", function() {
    const el = marker.getElement();
    if (el) el.setAttribute("data-crossing-id", c.crossingId);
  });

  // Popup
  marker.bindPopup(rfPopupHtml(c), {
    maxWidth: 240,
    minWidth: 200,
    closeButton: true,
    autoPanPadding: [20, 20],
  });

  // Click → open detail panel
  marker.on("click", function() {
    rfOpenDetail(c.crossingId);
  });

  rfMarkers[c.crossingId] = { marker, c };
  rfApplyVisibility(c.crossingId);
}

/* ── Popup HTML ────────────────────────────────────────────── */
function rfPopupHtml(c) {
  const eto = c.estimatedTimeToOpen > 0 ? rfFmtSecs(c.estimatedTimeToOpen) : "—";
  const trafficClass = c.trafficLevel || "LOW";

  return (
    '<div class="rf-popup">' +
      '<div class="rf-popup-top">' +
        '<span class="rf-popup-id">' + rfEsc(c.crossingId) + '</span>' +
        '<span class="rf-popup-badge ' + c.status + '"><span class="rp-dot"></span>' + c.status + '</span>' +
      '</div>' +
      '<div class="rf-popup-loc">' + rfEsc(c.location) + '</div>' +
      '<div class="rf-popup-stats">' +
        '<div><div class="rf-popup-stat-label">ETO</div><div class="rf-popup-stat-val cyan">' + eto + '</div></div>' +
        '<div><div class="rf-popup-stat-label">Avg Closure</div><div class="rf-popup-stat-val">' + (c.avgClosureTime || "—") + 's</div></div>' +
        '<div><div class="rf-popup-stat-label">Traffic</div><div class="rf-popup-stat-val"><span class="map-traffic-chip ' + trafficClass + '">' + trafficClass + '</span></div></div>' +
        '<div><div class="rf-popup-stat-label">Updated</div><div class="rf-popup-stat-val">' + rfFmtTime(c.lastUpdated) + '</div></div>' +
      '</div>' +
      '<button class="rf-popup-btn" onclick="rfOpenDetail(\'' + rfEsc(c.crossingId) + '\')">View Full Details</button>' +
    '</div>'
  );
}

/* ── Update existing marker on Socket.io event ─────────────── */
function updateMapMarker(c) {
  if (!rfMap) return;

  if (!rfMarkers[c.crossingId]) {
    rfCreateMarker(c);
    return;
  }

  const entry = rfMarkers[c.crossingId];
  entry.c = c;

  // Swap icon
  entry.marker.setIcon(rfMakeIcon(c.status));

  // Update popup content
  entry.marker.setPopupContent(rfPopupHtml(c));

  // Bounce animation — get DOM element via Leaflet's _icon
  const iconEl = entry.marker._icon;
  if (iconEl) {
    const pinEl = iconEl.querySelector(".rf-marker-pin");
    if (pinEl) {
      pinEl.style.animation = "none";
      void pinEl.offsetWidth; // reflow
      iconEl.querySelector(".rf-marker").classList.add("rf-marker-bounce");
      setTimeout(() => {
        const wrap = iconEl.querySelector(".rf-marker");
        if (wrap) wrap.classList.remove("rf-marker-bounce");
      }, 600);
    }
  }

  rfApplyVisibility(c.crossingId);

  // Refresh detail panel if this crossing is open
  if (rfSelectedId === c.crossingId) rfRenderDetailContent(c);

  rfUpdateStats();
}

/* ── Visibility (filter + search) ─────────────────────────── */
function rfApplyVisibility(id) {
  const entry = rfMarkers[id];
  if (!entry) return;

  const c = entry.c;
  const filterPass = rfFilter === "ALL" || c.status === rfFilter;
  const searchPass = !rfSearchTerm ||
    c.crossingId.toLowerCase().indexOf(rfSearchTerm) !== -1 ||
    c.location.toLowerCase().indexOf(rfSearchTerm) !== -1;

  const visible = filterPass && searchPass;

  const iconEl = entry.marker._icon;
  if (iconEl) {
    const wrap = iconEl.querySelector(".rf-marker");
    if (wrap) {
      if (visible) wrap.classList.remove("dimmed");
      else wrap.classList.add("dimmed");
    }
  }
}

function rfApplyAllVisibility() {
  Object.keys(rfMarkers).forEach(id => rfApplyVisibility(id));
}

/* ── Filter chips ──────────────────────────────────────────── */
function mapSetFilter(status, btn) {
  rfFilter = status;

  document.querySelectorAll(".map-filter-btn").forEach(b => b.classList.remove("active"));
  if (btn) btn.classList.add("active");

  rfApplyAllVisibility();
  rfUpdateCounter();
}

/* ── Search ────────────────────────────────────────────────── */
function mapSearch(val) {
  rfSearchTerm = val.trim().toLowerCase();

  const clearBtn = document.getElementById("mapSearchClear");
  if (clearBtn) clearBtn.style.display = rfSearchTerm ? "" : "none";

  rfApplyAllVisibility();

  // Pan to first matching crossing
  if (rfSearchTerm) {
    const match = Object.values(rfMarkers).find(function(entry) {
      return entry.c.crossingId.toLowerCase().indexOf(rfSearchTerm) !== -1 ||
             entry.c.location.toLowerCase().indexOf(rfSearchTerm) !== -1;
    });
    if (match && rfMap) {
      rfMap.setView([match.c.lat, match.c.lng], 13, { animate: true, duration: 0.6 });
    }
  }

  rfUpdateCounter();
}

function mapClearSearch() {
  const inp = document.getElementById("mapSearchInput");
  if (inp) inp.value = "";
  rfSearchTerm = "";
  const clearBtn = document.getElementById("mapSearchClear");
  if (clearBtn) clearBtn.style.display = "none";
  rfApplyAllVisibility();
  rfUpdateCounter();
}

/* ── Fit all ───────────────────────────────────────────────── */
function mapFitAll() {
  if (!rfMap) return;

  const all = Object.values(crossingsMap);
  if (!all.length) return;

  const visible = all.filter(function(c) {
    const filterPass = rfFilter === "ALL" || c.status === rfFilter;
    const searchPass = !rfSearchTerm ||
      c.crossingId.toLowerCase().indexOf(rfSearchTerm) !== -1 ||
      c.location.toLowerCase().indexOf(rfSearchTerm) !== -1;
    return filterPass && searchPass;
  });

  const targets = visible.length > 0 ? visible : all;
  rfMap.fitBounds(targets.map(c => [c.lat, c.lng]), { padding: [40, 40], maxZoom: 14, animate: true });
}

/* ── Tile toggle ───────────────────────────────────────────── */
function mapToggleTile() {
  rfApplyTile(rfTileMode === "dark" ? "light" : "dark");
}

/* ── Stats bar ─────────────────────────────────────────────── */
function rfUpdateStats() {
  const all = Object.values(crossingsMap);
  const open    = all.filter(c => c.status === "OPEN").length;
  const closing = all.filter(c => c.status === "CLOSING").length;
  const closed  = all.filter(c => c.status === "CLOSED").length;

  const setEl = function(id, val) { const el = document.getElementById(id); if (el) el.textContent = val; };
  setEl("mapStatOpen",    open);
  setEl("mapStatClosing", closing);
  setEl("mapStatClosed",  closed);
  setEl("mapStatTime", new Date().toLocaleTimeString("en-IN", { hour12: false }));
}

/* ── Crossing counter badge ────────────────────────────────── */
function rfUpdateCounter() {
  const el = document.getElementById("mapCrossingCount");
  if (!el) return;

  const all = Object.values(rfMarkers);
  const visible = all.filter(function(entry) {
    const c = entry.c;
    const fp = rfFilter === "ALL" || c.status === rfFilter;
    const sp = !rfSearchTerm ||
      c.crossingId.toLowerCase().indexOf(rfSearchTerm) !== -1 ||
      c.location.toLowerCase().indexOf(rfSearchTerm) !== -1;
    return fp && sp;
  }).length;

  el.textContent = rfSearchTerm || rfFilter !== "ALL"
    ? visible + " of " + all.length
    : String(all.length);
}

/* ── Detail panel ──────────────────────────────────────────── */
function rfOpenDetail(crossingId) {
  rfSelectedId = crossingId;
  const c = crossingsMap[crossingId];
  if (!c) return;

  rfRenderDetailContent(c);

  const panel = document.getElementById("mapDetailPanel");
  if (panel) panel.classList.add("open");
}

function mapCloseDetail() {
  rfSelectedId = null;
  const panel = document.getElementById("mapDetailPanel");
  if (panel) panel.classList.remove("open");
}

function rfRenderDetailContent(c) {
  const el = document.getElementById("mapDetailContent");
  if (!el) return;

  const statusValClass =
    c.status === "OPEN"    ? "open"   :
    c.status === "CLOSING" ? "yellow" : "red";

  const eto = (c.estimatedTimeToOpen > 0) ? rfFmtSecs(c.estimatedTimeToOpen) : (c.status === "OPEN" ? "—" : rfFmtSecs(c.avgClosureTime));

  el.innerHTML = (
    '<div class="map-detail-inner">' +
      '<div class="map-detail-status-col">' +
        '<div class="map-detail-status-ring ' + c.status + '">' + c.status + '</div>' +
        '<div class="map-detail-id">' + rfEsc(c.crossingId) + '</div>' +
      '</div>' +
      '<div class="map-detail-info-col">' +
        '<div class="map-detail-location">' + rfEsc(c.location) + '</div>' +
        '<div class="map-detail-grid">' +
          '<div class="map-detail-row"><div class="map-detail-key">Est. Open In</div><div class="map-detail-val accent">' + eto + '</div></div>' +
          '<div class="map-detail-row"><div class="map-detail-key">Avg Closure</div><div class="map-detail-val">' + (c.avgClosureTime || "—") + 's</div></div>' +
          '<div class="map-detail-row"><div class="map-detail-key">Traffic</div><div class="map-detail-val"><span class="map-traffic-chip ' + (c.trafficLevel || "LOW") + '">' + (c.trafficLevel || "LOW") + '</span></div></div>' +
          '<div class="map-detail-row"><div class="map-detail-key">Total Closures</div><div class="map-detail-val">' + (c.totalClosures || 0) + '</div></div>' +
          '<div class="map-detail-row"><div class="map-detail-key">Coordinates</div><div class="map-detail-val">' + (c.lat ? c.lat.toFixed(4) : "—") + ', ' + (c.lng ? c.lng.toFixed(4) : "—") + '</div></div>' +
          '<div class="map-detail-row"><div class="map-detail-key">Last Updated</div><div class="map-detail-val">' + rfFmtTime(c.lastUpdated) + '</div></div>' +
        '</div>' +
      '</div>' +
    '</div>'
  );
}

/* ── Hook into app.js switchTab ────────────────────────────── */
// Override the switchTab map branch to call initMap properly.
// This extends (does not break) app.js's switchTab function.
(function rfHookSwitchTab() {
  const originalSwitch = window.switchTab;

  if (typeof originalSwitch === "function") {
    window.switchTab = function(name) {
      originalSwitch.apply(this, arguments);
      if (name === "map") {
        if (!rfMap) {
          initMap();
        } else {
          setTimeout(function() { rfMap.invalidateSize(); }, 120);
        }
        rfUpdateStats();
        rfUpdateCounter();
      }
    };
  } else {
    // switchTab not yet defined — retry
    setTimeout(rfHookSwitchTab, 200);
  }
})();

/* ── Hook into Socket.io crossing:update ───────────────────── */
// app.js emits updateMapMarker(c) — that function is defined here,
// so it will be called automatically. No extra wiring needed.

/* ── Periodic stats refresh ─────────────────────────────────── */
setInterval(function() {
  if (document.getElementById("tab-map") &&
      document.getElementById("tab-map").classList.contains("active")) {
    rfUpdateStats();
  }
}, 5000);