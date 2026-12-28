const state = {
  episodes: [],
  activeId: null,
};

const els = {
  list: document.getElementById("episodesList"),
  count: document.getElementById("episodeCount"),
  search: document.getElementById("searchInput"),
  journal: document.getElementById("journalFilter"),
  np: document.getElementById("nowPlaying"),
  npJournal: document.getElementById("npJournal"),
  npDate: document.getElementById("npDate"),
  npTitle: document.getElementById("npTitle"),
  npSummary: document.getElementById("npSummary"),
  npPubmed: document.getElementById("npPubmed"),
  npDownload: document.getElementById("npDownload"),
  npKeyPoints: document.getElementById("npKeyPoints"),
  audio: document.getElementById("audioPlayer"),
};

function formatDuration(sec) {
  if (!sec || Number.isNaN(sec)) return "";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m} min ${String(s).padStart(2, "0")} s`;
}

function selectEpisode(ep, autoplay = false) {
  state.activeId = ep.id;
  els.np.classList.remove("hidden");
  els.npJournal.textContent = ep.journal;
  els.npDate.textContent = [ep.date, ep.duration_label || formatDuration(ep.duration_sec)].filter(Boolean).join(" · ");
  els.npTitle.textContent = ep.title;
  els.npSummary.textContent = ep.summary || "";
  els.npPubmed.href = ep.pubmed_url || `https://pubmed.ncbi.nlm.nih.gov/${ep.pmid}/`;
  els.npDownload.href = ep.audio;
  els.audio.src = ep.audio;
  if (autoplay) els.audio.play().catch(() => {});

  if (ep.key_points && ep.key_points.length) {
    els.npKeyPoints.innerHTML = `<h3>À retenir en pratique</h3><ul>${ep.key_points
      .map((pt) => `<li>${escapeHtml(pt)}</li>`)
      .join("")}</ul>`;
  } else {
    els.npKeyPoints.innerHTML = "";
  }
  render();
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[m]));
}

function getFiltered() {
  const q = els.search.value.trim().toLowerCase();
  const j = els.journal.value;
  return state.episodes.filter((ep) => {
    if (j && ep.journal !== j) return false;
    if (!q) return true;
    const hay = `${ep.title} ${ep.journal} ${ep.summary || ""} ${(ep.key_points || []).join(" ")}`.toLowerCase();
    return hay.includes(q);
  });
}

function render() {
  const filtered = getFiltered();
  els.count.textContent = `${filtered.length} épisode${filtered.length > 1 ? "s" : ""}`;
  if (!filtered.length) {
    els.list.innerHTML = `<div class="empty">Aucun épisode ne correspond à votre recherche.</div>`;
    return;
  }
  els.list.innerHTML = filtered
    .map((ep) => {
      const isActive = ep.id === state.activeId;
      const meta = [ep.date, ep.duration_label || formatDuration(ep.duration_sec)].filter(Boolean).join(" · ");
      return `
        <article class="episode-card ${isActive ? "active" : ""}" data-id="${escapeHtml(ep.id)}">
          <div class="ep-top">
            <span class="badge">${escapeHtml(ep.journal)}</span>
            <span class="muted">${escapeHtml(meta)}</span>
          </div>
          <h3 class="ep-title">${escapeHtml(ep.title)}</h3>
          <p class="ep-summary">${escapeHtml(ep.summary || "")}</p>
        </article>
      `;
    })
    .join("");

  els.list.querySelectorAll(".episode-card").forEach((card) => {
    card.addEventListener("click", () => {
      const ep = state.episodes.find((item) => item.id === card.dataset.id);
      if (ep) selectEpisode(ep, true);
    });
  });
}

document.querySelectorAll(".speed-group button").forEach((btn) => {
  btn.addEventListener("click", () => {
    const rate = parseFloat(btn.dataset.speed);
    els.audio.playbackRate = rate;
    document.querySelectorAll(".speed-group button").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
  });
});

els.search.addEventListener("input", render);
els.journal.addEventListener("change", render);

async function init() {
  try {
    const res = await fetch("episodes.json", { cache: "no-store" });
    const data = await res.json();
    state.episodes = Array.isArray(data) ? data.sort((a, b) => (b.date || "").localeCompare(a.date || "")) : [];
    const journals = [...new Set(state.episodes.map((e) => e.journal).filter(Boolean))].sort();
    journals.forEach((j) => {
      const opt = document.createElement("option");
      opt.value = j;
      opt.textContent = j;
      els.journal.appendChild(opt);
    });
    if (state.episodes.length) {
      selectEpisode(state.episodes[0], false);
    } else {
      render();
    }
  } catch (err) {
    els.list.innerHTML = `<div class="empty">Impossible de charger episodes.json.</div>`;
  }
}

init();
