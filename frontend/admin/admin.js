// ─────────────────────────────────────────────────────
//  frontend/admin/admin.js
//  RailFlow v2 — Admin Panel JavaScript.
//  Features:
//    1. Load and render all crossings in the table
//    2. Per-row status change (opens modal)
//    3. Per-row edit crossing metadata (location, avgTime, lat, lng)
//    4. Quick actions: Simulate All, Open All, Close All
//    5. Logout
// ─────────────────────────────────────────────────────

/* ═══════════════════════════════════════════
   STATE
═══════════════════════════════════════════ */

let crossings       = [];   // All crossing objects from API
let editingId       = null; // crossingId currently being edited
let statusTargetId  = null; // crossingId for status change modal

/* ═══════════════════════════════════════════
   INIT — Check auth then load data
═══════════════════════════════════════════ */

(async function init() {
  // Verify the session is still valid
  try {
    const res  = await fetch("/admin/check-auth");
    const json = await res.json();
    if (!json.success) {
      window.location.href = "/admin/login";
      return;
    }
  } catch {
    window.location.href = "/admin/login";
    return;
  }

  await loadCrossings();
})();

/* ═══════════════════════════════════════════
   LOAD & RENDER TABLE
═══════════════════════════════════════════ */

async function loadCrossings() {
  try {
    const res  = await fetch("/api/crossings");
    const json = await res.json();
    if (!json.success) throw new Error("API error");

    crossings = json.data;
    renderTable();
  } catch (err) {
    document.getElementById("tableBody").innerHTML =
      `<tr><td colspan="8" class="loading-row" style="color:var(--closed)">
        ⚠️ Failed to load crossings — is the backend running?
      </td></tr>`;
  }
}

function renderTable() {
  const tbody = document.getElementById("tableBody");

  if (!crossings.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="loading-row">No crossings found.</td></tr>`;
    return;
  }

  tbody.innerHTML = crossings.map((c) => `
    <tr id="row-${c.crossingId}">
      <td class="id-cell">${esc(c.crossingId)}</td>
      <td>${esc(c.location)}</td>
      <td>
        <span class="s-pill ${c.status}">
          <span class="pip"></span>${c.status}
        </span>
      </td>
      <td><span class="t-chip ${c.trafficLevel}">${c.trafficLevel}</span></td>
      <td>${c.avgClosureTime}s</td>
      <td>${c.totalClosures ?? 0}</td>
      <td>${fmtTime(c.lastUpdated)}</td>
      <td>
        <div class="action-group">
          <button class="btn-act status"
            onclick="openStatusModal('${esc(c.crossingId)}')">
            Status
          </button>
          <button class="btn-act edit"
            onclick="openEditModal('${esc(c.crossingId)}')">
            Edit
          </button>
          <button class="btn-act delete"
            onclick="confirmDeleteCrossing('${esc(c.crossingId)}')">
            Delete
          </button>
        </div>
      </td>
    </tr>
  `).join("");
}

/* ═══════════════════════════════════════════
   STATUS CHANGE MODAL
═══════════════════════════════════════════ */

function openStatusModal(id) {
  statusTargetId = id;
  document.getElementById("statusModalId").textContent = id;
  document.getElementById("statusFeedback").textContent = "";
  document.getElementById("statusFeedback").className = "modal-feedback";
  document.getElementById("statusOverlay").classList.add("open");
}

function closeStatusModal(e) {
  // Close only on overlay click or explicit call (not modal content click)
  if (e && e.target !== document.getElementById("statusOverlay")) return;
  document.getElementById("statusOverlay").classList.remove("open");
  statusTargetId = null;
}

async function applyStatus(newStatus) {
  if (!statusTargetId) return;

  const fb = document.getElementById("statusFeedback");
  fb.textContent = "Applying…";
  fb.className   = "modal-feedback";

  try {
    const res  = await fetch("/api/update-status", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ crossingId: statusTargetId, status: newStatus }),
    });
    const json = await res.json();

    if (json.success) {
      fb.textContent = `✓ Status updated to ${newStatus}`;
      fb.className   = "modal-feedback ok";

      // Update local data and re-render table row
      const idx = crossings.findIndex((c) => c.crossingId === statusTargetId);
      if (idx !== -1) {
        crossings[idx].status       = newStatus;
        crossings[idx].lastUpdated  = new Date().toISOString();
        crossings[idx].trafficLevel =
          newStatus === "OPEN" ? "LOW" : newStatus === "CLOSING" ? "MEDIUM" : "HIGH";
      }
      renderTable();

      // Close after a short delay so user sees success message
      setTimeout(() => {
        document.getElementById("statusOverlay").classList.remove("open");
        statusTargetId = null;
      }, 900);
    } else {
      fb.textContent = `✗ Error: ${json.message}`;
      fb.className   = "modal-feedback err";
    }
  } catch (err) {
    fb.textContent = "✗ Network error";
    fb.className   = "modal-feedback err";
  }
}

/* ═══════════════════════════════════════════
   EDIT MODAL
═══════════════════════════════════════════ */

function openEditModal(id) {
  editingId = id;
  const c   = crossings.find((c) => c.crossingId === id);
  if (!c) return;

  document.getElementById("modalId").textContent    = id;
  document.getElementById("editLocation").value     = c.location;
  document.getElementById("editAvgTime").value      = c.avgClosureTime;
  document.getElementById("editLat").value          = c.lat ?? "";
  document.getElementById("editLng").value          = c.lng ?? "";
  document.getElementById("modalFeedback").textContent = "";
  document.getElementById("modalFeedback").className   = "modal-feedback";
  document.getElementById("modalOverlay").classList.add("open");
}

function closeModal(e) {
  if (e && e.target !== document.getElementById("modalOverlay")) return;
  document.getElementById("modalOverlay").classList.remove("open");
  editingId = null;
}

async function saveEdit() {
  if (!editingId) return;

  const saveBtn  = document.getElementById("saveBtn");
  const fb       = document.getElementById("modalFeedback");
  const location = document.getElementById("editLocation").value.trim();
  const avgTime  = document.getElementById("editAvgTime").value;
  const lat      = document.getElementById("editLat").value;
  const lng      = document.getElementById("editLng").value;

  if (!location) {
    fb.textContent = "✗ Location name is required";
    fb.className   = "modal-feedback err";
    return;
  }

  saveBtn.disabled    = true;
  saveBtn.textContent = "Saving…";
  fb.textContent      = "";

  try {
    const res = await fetch(`/api/admin/crossing/${encodeURIComponent(editingId)}`, {
      method:  "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location,
        avgClosureTime: avgTime,
        lat,
        lng,
      }),
    });
    const json = await res.json();

    if (json.success) {
      fb.textContent = "✓ Changes saved successfully";
      fb.className   = "modal-feedback ok";

      // Update local array and re-render
      const idx = crossings.findIndex((c) => c.crossingId === editingId);
      if (idx !== -1) {
        crossings[idx].location       = location;
        crossings[idx].avgClosureTime = Number(avgTime);
        crossings[idx].lat            = Number(lat);
        crossings[idx].lng            = Number(lng);
      }
      renderTable();

      setTimeout(() => {
        document.getElementById("modalOverlay").classList.remove("open");
        editingId = null;
      }, 900);
    } else {
      fb.textContent = `✗ ${json.message}`;
      fb.className   = "modal-feedback err";
    }
  } catch (err) {
    fb.textContent = "✗ Network error";
    fb.className   = "modal-feedback err";
  } finally {
    saveBtn.disabled    = false;
    saveBtn.textContent = "Save Changes";
  }
}

/* ═══════════════════════════════════════════
   QUICK ACTIONS
═══════════════════════════════════════════ */

// Fire one simulate request (picks a random crossing server-side)
async function simulateAll() {
  // Send 3 simulate requests with small delays so they feel staggered
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve, i * 400));
    await fetch("/api/simulate", { method: "POST" }).catch(() => {});
  }
  await loadCrossings(); // Refresh table
}

// Open every crossing
async function setAllOpen() {
  await bulkStatus("OPEN");
}

// Close every crossing
async function setAllClosed() {
  await bulkStatus("CLOSED");
}

async function bulkStatus(status) {
  const requests = crossings.map((c) =>
    fetch("/api/update-status", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ crossingId: c.crossingId, status }),
    })
  );
  await Promise.all(requests).catch((err) => console.error("bulkStatus error:", err));
  await loadCrossings(); // Refresh table after all updates
}

/* ═══════════════════════════════════════════
   LOGOUT
═══════════════════════════════════════════ */

async function logout() {
  try {
    await fetch("/admin/logout", { method: "POST" });
  } catch {}
  window.location.href = "/admin/login";
}

/* ═══════════════════════════════════════════
   UTILITIES
═══════════════════════════════════════════ */

function fmtTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    hour12:  false,
    day:     "2-digit",
    month:   "short",
    hour:    "2-digit",
    minute:  "2-digit",
  });
}

function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}


/* ═══════════════════════════════════════════
   DELETE CROSSING (additive — does not alter
   any existing function above)
═══════════════════════════════════════════ */

async function confirmDeleteCrossing(id) {
  if (!confirm("Delete crossing " + id + "? This cannot be undone.")) return;

  try {
    const res  = await fetch("/api/admin/crossing/" + encodeURIComponent(id), { method: "DELETE" });
    const json = await res.json();
    if (json.success) {
      crossings = crossings.filter((c) => c.crossingId !== id);
      renderTable();
      if (window.lucide) lucide.createIcons();
      if (typeof apRefreshFromCrossings === "function") apRefreshFromCrossings();
    } else {
      alert("Delete failed: " + json.message);
    }
  } catch (err) {
    alert("Network error while deleting crossing.");
  }
}

/* ═══════════════════════════════════════════
   ADD CROSSING MODAL (additive)
═══════════════════════════════════════════ */

function openAddModal() {
  document.getElementById("addCrossingId").value = "";
  document.getElementById("addLocation").value = "";
  document.getElementById("addAvgTime").value = "120";
  document.getElementById("addLat").value = "22.5726";
  document.getElementById("addLng").value = "88.3639";
  document.getElementById("addFeedback").textContent = "";
  document.getElementById("addFeedback").className = "modal-feedback";
  document.getElementById("addOverlay").classList.add("open");
}

function closeAddModal(e) {
  if (e && e.target !== document.getElementById("addOverlay")) return;
  document.getElementById("addOverlay").classList.remove("open");
}

async function submitAddCrossing() {
  const btn = document.getElementById("addBtn");
  const fb  = document.getElementById("addFeedback");

  const crossingId = document.getElementById("addCrossingId").value.trim();
  const location   = document.getElementById("addLocation").value.trim();
  const avgClosureTime = document.getElementById("addAvgTime").value;
  const lat = document.getElementById("addLat").value;
  const lng = document.getElementById("addLng").value;

  if (!crossingId || !location) {
    fb.textContent = "✗ Crossing ID and location are required";
    fb.className = "modal-feedback err";
    return;
  }

  btn.disabled = true;
  btn.textContent = "Creating…";
  fb.textContent = "";

  try {
    const res = await fetch("/api/admin/crossing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ crossingId, location, lat, lng, avgClosureTime }),
    });
    const json = await res.json();

    if (json.success) {
      fb.textContent = "✓ Crossing created successfully";
      fb.className = "modal-feedback ok";
      crossings.push({ ...json.data, estimatedTimeToOpen: 0 });
      renderTable();
      if (window.lucide) lucide.createIcons();
      if (typeof apRefreshFromCrossings === "function") apRefreshFromCrossings();
      setTimeout(() => { document.getElementById("addOverlay").classList.remove("open"); }, 900);
    } else {
      fb.textContent = "✗ " + json.message;
      fb.className = "modal-feedback err";
    }
  } catch (err) {
    fb.textContent = "✗ Network error";
    fb.className = "modal-feedback err";
  } finally {
    btn.disabled = false;
    btn.textContent = "Create Crossing";
  }
}

/* ═══════════════════════════════════════════
   CSV EXPORTS (additive)
═══════════════════════════════════════════ */

function exportCrossingsCSV() {
  window.location.href = "/api/export/crossings";
}

function exportEventsCSV() {
  window.location.href = "/api/export/events";
}