async function loadTrainSchedules() {
  const grid = document.getElementById("train-grid");
  const loader = document.getElementById("train-loading");

  try {
    loader.style.display = "flex";
    grid.innerHTML = "";

    const res = await fetch("/api/trains");
    const data = await res.json();

    if (!Array.isArray(data)) throw new Error("Invalid response");

    grid.innerHTML = data.map(train => `
      <div class="train-card" style="--tc-color:${
        train.status === "Delayed" ? "#ef4444" :
        train.status === "Cancelled" ? "#5b6b85" :
        "#22c55e"
      }">
        
        <div class="train-top">
          <div>
            <div class="train-number">${train.trainNumber}</div>
            <div class="train-name">${train.trainName}</div>
          </div>

          <div>
            <div class="train-time">${train.scheduledTime}</div>
            <div class="train-time-label">Scheduled</div>
          </div>
        </div>

        <div class="train-meta-row">
          <span class="train-chip direction-${train.direction.toLowerCase()}">
            ${train.direction}
          </span>

          <span class="train-chip status-${train.status.toLowerCase().replace(" ", "")}">
            ${train.status}
          </span>

          <span class="train-chip">${train.type}</span>
        </div>

        <div class="train-route">
          <span class="train-route-label">Crossings:</span>
          ${train.crossingIds.map(id =>
            `<span class="train-route-stop">${id}</span>`
          ).join(" <span class='train-route-arrow'>→</span> ")}
        </div>

      </div>
    `).join("");

  } catch (err) {
    console.error(err);
    grid.innerHTML = `<div style="color:#ef4444;font-family:monospace;">
      Failed to load train schedules
    </div>`;
  } finally {
    loader.style.display = "none";
  }
}