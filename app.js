// Set this to your Vercel deployment URL (e.g. "https://your-resolver.vercel.app")
// or open the site with ?resolver=https://your-resolver.vercel.app once.
const DEFAULT_RESOLVER_BASE = "https://movie-resolver.vercel.app";

function getResolverBase() {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get("resolver");
  if (fromQuery) {
    const clean = fromQuery.replace(/\/+$/, "");
    try { localStorage.setItem("resolverBase", clean); } catch {}
    return clean;
  }
  try {
    const saved = localStorage.getItem("resolverBase");
    if (saved) return saved.replace(/\/+$/, "");
  } catch {}
  return DEFAULT_RESOLVER_BASE.replace(/\/+$/, "");
}

const SERVER_LABELS = {
  CLOUD: "Cloud Direct",
  FSL: "FSL Server",
  PIXELDRAIN: "Pixeldrain",
  ZDOWNLOAD: "10Gbps Direct",
};

let allMovies = [];
let activeFilter = "ALL";
let currentStreamUrl = "";
let currentAvailable = {};
let failedSources = new Set();

const movieGrid = document.getElementById("movieGrid");
const emptyState = document.getElementById("emptyState");
const searchInput = document.getElementById("searchInput");
const countBadge = document.getElementById("countBadge");
const filterBar = document.getElementById("filterBar");

const playerModal = document.getElementById("playerModal");
const modalTitle = document.getElementById("modalTitle");
const videoPlayer = document.getElementById("videoPlayer");
const playerStatus = document.getElementById("playerStatus");
const serverButtons = document.getElementById("serverButtons");
const openDirectLink = document.getElementById("openDirectLink");
const copyLinkBtn = document.getElementById("copyLinkBtn");
const closeModalBtn = document.getElementById("closeModalBtn");

function matchesCategory(title, filter) {
  if (filter === "ALL") return true;
  const t = title.toLowerCase();
  if (filter === "SERIES") return /\bs\d{1,2}\b|web series|season|ep\./i.test(t);
  if (filter === "BOLLYWOOD") return t.includes("bollywood") || t.includes("hindi movie");
  if (filter === "HOLLYWOOD") return t.includes("hollywood");
  if (filter === "SOUTH") return t.includes("south") || t.includes("tamil") || t.includes("telugu") || t.includes("malayalam") || t.includes("kannada");
  return true;
}

function renderMovies() {
  const q = searchInput.value.trim().toLowerCase();
  const filtered = allMovies.filter((m) => {
    if (!matchesCategory(m.title, activeFilter)) return false;
    if (q && !m.title.toLowerCase().includes(q)) return false;
    return true;
  });

  countBadge.textContent = `${filtered.length} titles`;
  movieGrid.innerHTML = "";
  emptyState.classList.toggle("hidden", filtered.length > 0);

  const frag = document.createDocumentFragment();
  for (const movie of filtered) {
    const card = document.createElement("div");
    card.className = "movie-card";
    card.innerHTML = `
      <div class="poster-wrap">
        <img src="${movie.logo || ""}" alt="" loading="lazy" referrerpolicy="no-referrer" />
      </div>
      <div class="card-title"></div>
    `;
    card.querySelector(".card-title").textContent = movie.title;
    card.addEventListener("click", () => openMovie(movie));
    frag.appendChild(card);
  }
  movieGrid.appendChild(frag);
}

function renderServerButtons(activeSource) {
  serverButtons.innerHTML = "";
  for (const key of ["CLOUD", "FSL", "PIXELDRAIN", "ZDOWNLOAD"]) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "srv-btn" + (key === activeSource ? " active" : "");
    btn.textContent = SERVER_LABELS[key];
    const resolvedUrl = currentAvailable[key];
    btn.disabled = !resolvedUrl;
    if (resolvedUrl) {
      btn.addEventListener("click", () => startPlayback(resolvedUrl, key));
    }
    serverButtons.appendChild(btn);
  }
}

function startPlayback(url, source) {
  currentStreamUrl = url;
  openDirectLink.href = url;
  renderServerButtons(source);
  playerStatus.classList.add("hidden");
  videoPlayer.dataset.source = source || "";
  videoPlayer.src = url;
  videoPlayer.play().catch(() => {});
}

videoPlayer.addEventListener("error", () => {
  const curSrc = videoPlayer.dataset.source;
  if (!curSrc || playerModal.classList.contains("hidden")) return;
  failedSources.add(curSrc);
  for (const nextKey of ["FSL", "CLOUD", "PIXELDRAIN", "ZDOWNLOAD"]) {
    if (!failedSources.has(nextKey) && currentAvailable[nextKey]) {
      playerStatus.textContent = `${SERVER_LABELS[curSrc] || curSrc} failed in browser, trying ${SERVER_LABELS[nextKey]}...`;
      playerStatus.classList.remove("hidden");
      startPlayback(currentAvailable[nextKey], nextKey);
      return;
    }
  }
  playerStatus.textContent = "Browser could not play this format/server. Try Copy URL / Open Direct in VLC.";
  playerStatus.classList.remove("hidden");
});

async function openMovie(movie) {
  modalTitle.textContent = movie.title;
  currentStreamUrl = "";
  currentAvailable = {};
  failedSources = new Set();
  videoPlayer.dataset.source = "";
  serverButtons.innerHTML = "";
  videoPlayer.removeAttribute("src");
  videoPlayer.load();
  playerStatus.textContent = "Resolving servers in parallel...";
  playerStatus.classList.remove("hidden");
  playerModal.classList.remove("hidden");

  try {
    const base = getResolverBase();
    const res = await fetch(`${base}/api/resolve?url=${encodeURIComponent(movie.url)}&source=AUTO`);
    const data = await res.json();
    currentAvailable = data.available || {};
    if (!res.ok || !data.url) {
      openDirectLink.href = movie.url;
      currentStreamUrl = movie.url;
      playerStatus.textContent = data.error || "No playable server found.";
      renderServerButtons(null);
      return;
    }
    startPlayback(data.url, data.source);
  } catch (err) {
    openDirectLink.href = movie.url;
    currentStreamUrl = movie.url;
    playerStatus.textContent = "Failed to resolve stream: " + err.message;
  }
}

function closeModal() {
  videoPlayer.pause();
  videoPlayer.removeAttribute("src");
  videoPlayer.load();
  playerModal.classList.add("hidden");
}

closeModalBtn.addEventListener("click", closeModal);
playerModal.addEventListener("click", (e) => {
  if (e.target === playerModal) closeModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !playerModal.classList.contains("hidden")) closeModal();
});

copyLinkBtn.addEventListener("click", async () => {
  if (!currentStreamUrl) return;
  try {
    await navigator.clipboard.writeText(currentStreamUrl);
    copyLinkBtn.textContent = "Copied!";
    setTimeout(() => (copyLinkBtn.textContent = "Copy URL"), 1500);
  } catch {}
});

searchInput.addEventListener("input", renderMovies);
filterBar.addEventListener("click", (e) => {
  const btn = e.target.closest(".chip");
  if (!btn) return;
  filterBar.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
  btn.classList.add("active");
  activeFilter = btn.dataset.filter;
  renderMovies();
});

async function init() {
  try {
    const res = await fetch("/api/playlist");
    const data = await res.json();
    allMovies = data.movies || [];
    renderMovies();
  } catch (err) {
    countBadge.textContent = "Error loading playlist";
  }
}

init();
