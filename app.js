const searchInput = document.getElementById("searchInput");
const toast = document.getElementById("toast");
const toastText = document.getElementById("toastText");
const themeToggle = document.getElementById("themeToggle");
const navItems = document.querySelectorAll(".nav-item");
const tabs = document.querySelectorAll(".tab");
const matchList = document.getElementById("matchList");
const matchDialog = document.getElementById("matchDialog");

const leagues = [
  { id: "eng.1", name: "Premier League", short: "PL", logoClass: "england" },
  { id: "esp.1", name: "La Liga", short: "LL", logoClass: "spain" },
  { id: "ita.1", name: "Serie A", short: "SA", logoClass: "italy" },
  { id: "ger.1", name: "Bundesliga", short: "BL", logoClass: "germany" }
];

let matches = [];
let selectedDate = new Date();

function showToast(message) {
  toastText.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(showToast.timeout);
  showToast.timeout = window.setTimeout(() => toast.classList.remove("show"), 2200);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[char]);
}

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

function formatDateLabel(date) {
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return "Hom nay";
  if (date.toDateString() === tomorrow.toDateString()) return "Ngay mai";
  if (date.toDateString() === yesterday.toDateString()) return "Hom qua";
  return date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
}

function getMatchStatus(event) {
  const status = event.competitions?.[0]?.status?.type;
  if (status?.completed) return "finished";
  if (status?.state === "in") return "live";
  return "upcoming";
}

function formatMatchTime(dateString) {
  const date = new Date(dateString);
  return date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

async function fetchLeague(league) {
  const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.id}/scoreboard?dates=${localDateKey(selectedDate)}&limit=100`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`ESPN ${league.id}: ${response.status}`);
  const data = await response.json();

  return (data.events || []).map((event) => {
    const competition = event.competitions?.[0] || {};
    const competitors = competition.competitors || [];
    const home = competitors.find((team) => team.homeAway === "home") || competitors[0];
    const away = competitors.find((team) => team.homeAway === "away") || competitors[1];
    const status = getMatchStatus(event);
    return {
      id: event.id,
      name: `${home?.team?.displayName || ""} ${away?.team?.displayName || ""} ${league.name}`,
      league,
      home,
      away,
      status,
      date: event.date,
      clock: competition.status?.displayClock || competition.status?.type?.shortDetail || "",
      detail: competition.status?.type?.detail || "",
      venue: competition.venue?.fullName || "",
      broadcasts: (competition.broadcasts || []).flatMap((broadcast) => broadcast.names || []).join(", "),
      link: event.links?.find((link) => link.rel?.includes("summary"))?.href
        || `https://www.espn.com/soccer/match/_/gameId/${event.id}`
    };
  });
}

async function loadMatches() {
  matchList.innerHTML = '<div class="loading-state">Dang tai tran dau tu ESPN...</div>';
  document.getElementById("selectedDate").textContent =
    selectedDate.toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  document.getElementById("dateLabel").textContent = formatDateLabel(selectedDate);

  try {
    const groups = await Promise.allSettled(leagues.map(fetchLeague));
    matches = groups
      .filter((group) => group.status === "fulfilled")
      .flatMap((group) => group.value)
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    if (!matches.length) {
      matchList.innerHTML = '<div class="loading-state">Khong co tran dau nao trong ngay nay.</div>';
      document.getElementById("liveMatch").hidden = true;
      return;
    }

    document.getElementById("liveMatch").hidden = false;
    renderMatches();
    renderHero(matches.find((match) => match.status === "live") || matches[0]);
  } catch (error) {
    matchList.innerHTML = '<div class="loading-state">Khong the tai du lieu. Kiem tra ket noi mang.</div>';
  }
}

function renderMatches(filter = "all") {
  const query = searchInput.value.trim().toLowerCase();
  const visible = matches.filter((match) => {
    const statusMatches = filter === "all" || match.status === filter;
    const queryMatches = !query || match.name.toLowerCase().includes(query);
    return statusMatches && queryMatches;
  });

  if (!visible.length) {
    matchList.innerHTML = '<div class="loading-state">Khong tim thay tran dau phu hop.</div>';
    return;
  }

  matchList.innerHTML = visible.map((match) => {
    const statusText = match.status === "live"
      ? match.clock
      : match.status === "finished"
        ? "FT"
        : formatMatchTime(match.date);
    const scoreHome = match.status === "upcoming" ? "-" : match.home?.score || "0";
    const scoreAway = match.status === "upcoming" ? "-" : match.away?.score || "0";
    const statusClass = match.status === "live" ? "live-status" : match.status === "finished" ? "finished-status" : "";

    return `
      <article class="match-row clickable" data-status="${match.status}" data-name="${escapeHtml(match.name)}" data-match-id="${match.id}">
        <div class="match-status ${statusClass}">${match.status === "live" ? "<i></i>" : ""}<span>${escapeHtml(statusText)}</span></div>
        <div class="row-teams">
          <div><img class="team-logo" src="${escapeHtml(match.home?.team?.logo || "")}" alt=""><strong>${escapeHtml(match.home?.team?.displayName || "")}</strong></div>
          <div><img class="team-logo" src="${escapeHtml(match.away?.team?.logo || "")}" alt=""><strong>${escapeHtml(match.away?.team?.displayName || "")}</strong></div>
        </div>
        <div class="row-score ${match.status === "upcoming" ? "muted" : ""}"><strong>${escapeHtml(scoreHome)}</strong><strong>${escapeHtml(scoreAway)}</strong></div>
        <div class="row-league">
          <span class="league-logo ${match.league.logoClass}">${match.league.short}</span>
          <span>${escapeHtml(match.league.name)}</span>
        </div>
        <button class="row-action" aria-label="Xem chi tiet" data-match-id="${match.id}">
          <svg viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
        </button>
      </article>
    `;
  }).join("");

  matchList.querySelectorAll("[data-match-id]").forEach((element) => {
    element.addEventListener("click", () => openMatch(element.dataset.matchId));
  });
}

function renderHero(match) {
  const hero = document.getElementById("liveMatch");
  hero.querySelector(".match-meta").innerHTML =
    `<span class="live-pill"><i></i> ${match.status === "live" ? "TRUC Tiep" : match.status === "finished" ? "DA KET THUC" : "SAP TOI"}</span><span>${escapeHtml(match.league.name)}</span>`;
  hero.querySelector(".scoreboard").innerHTML = `
    <div class="team team-left">
      ${match.home?.team?.logo ? `<img class="hero-team-logo" src="${escapeHtml(match.home.team.logo)}" alt="">` : ""}
      <strong>${escapeHtml(match.home?.team?.displayName || "")}</strong>
    </div>
    <div class="score-center">
      <div class="score"><span>${match.status === "upcoming" ? "-" : escapeHtml(match.home?.score || "0")}</span><b>-</b><span>${match.status === "upcoming" ? "-" : escapeHtml(match.away?.score || "0")}</span></div>
      <small>${escapeHtml(match.status === "upcoming" ? formatMatchTime(match.date) : match.clock || match.detail)}</small>
    </div>
    <div class="team team-right">
      ${match.away?.team?.logo ? `<img class="hero-team-logo" src="${escapeHtml(match.away.team.logo)}" alt="">` : ""}
      <strong>${escapeHtml(match.away?.team?.displayName || "")}</strong>
    </div>`;
  hero.querySelector(".match-events").innerHTML =
    `<span>${escapeHtml(match.venue || "Dang cap nhat san dau")}</span>`;
  hero.dataset.matchId = match.id;
  document.getElementById("watchButton").textContent =
    match.status === "finished" ? "Xem ket qua" : match.status === "live" ? "Xem chi tiet" : "Xem lich dau";
}

async function openMatch(matchId) {
  const match = matches.find((item) => item.id === matchId);
  if (!match) return;

  document.getElementById("dialogLeague").textContent = match.league.name;
  document.getElementById("dialogTitle").textContent =
    `${match.home?.team?.displayName || "Doi nha"} - ${match.away?.team?.displayName || "Doi khach"}`;
  document.getElementById("dialogScore").innerHTML = `
    <div class="dialog-team"><img src="${escapeHtml(match.home?.team?.logo || "")}" alt=""><span>${escapeHtml(match.home?.team?.displayName || "")}</span></div>
    <div class="dialog-score-main">${match.status === "upcoming" ? "- : -" : `${escapeHtml(match.home?.score || "0")} : ${escapeHtml(match.away?.score || "0")}`}</div>
    <div class="dialog-team"><img src="${escapeHtml(match.away?.team?.logo || "")}" alt=""><span>${escapeHtml(match.away?.team?.displayName || "")}</span></div>`;
  document.getElementById("dialogDetails").innerHTML =
    `<span>Thoi gian: ${escapeHtml(match.status === "upcoming" ? formatMatchTime(match.date) : match.detail || match.clock)}</span>` +
    `<span>San dau: ${escapeHtml(match.venue || "Dang cap nhat")}</span>` +
    `<span>Kenh quoc te: ${escapeHtml(match.broadcasts || "Chua co thong tin kenh o khu vuc nay")}</span>`;
  const officialVideo = document.getElementById("officialVideo");
  officialVideo.hidden = true;
  document.getElementById("dialogWatch").href = match.link;
  document.getElementById("dialogWatch").textContent =
    match.status === "live"
      ? "Xem tai kenh phat hanh chinh thuc"
      : match.status === "upcoming"
        ? "Xem lich va thong tin tran dau"
        : "Xem highlight chinh thuc";

  try {
    const response = await fetch(
      `https://site.api.espn.com/apis/site/v2/sports/soccer/${match.league.id}/summary?event=${encodeURIComponent(match.id)}`
    );
    if (response.ok) {
      const summary = await response.json();
      const videos = summary.videos || [];
      const officialVideoItem = videos.find((video) =>
        video.links?.web?.href || video.links?.mobile?.href
      );

      if (officialVideoItem) {
        const link =
          officialVideoItem.links?.web?.href ||
          officialVideoItem.links?.mobile?.href ||
          match.link;
        document.getElementById("officialVideoLink").href = link;
        document.getElementById("officialVideoTitle").textContent =
          officialVideoItem.headline || "Video chinh thuc";
        officialVideo.hidden = false;
      }
    }
  } catch (error) {
    // The match summary remains available even when official video metadata is unavailable.
  }

  if (!match.broadcasts) {
    document.getElementById("dialogDetails").insertAdjacentHTML(
      "beforeend",
      "<span>Luu y: luong truc tiep phu thuoc quyen phat o tung quoc gia.</span>"
    );
  }
  matchDialog.showModal();
}

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    tabs.forEach((item) => item.classList.remove("active"));
    tab.classList.add("active");
    renderMatches(tab.dataset.tab);
  });
});

searchInput.addEventListener("input", () => {
  const activeTab = document.querySelector(".tab.active")?.dataset.tab || "all";
  renderMatches(activeTab);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "/" && document.activeElement !== searchInput) {
    event.preventDefault();
    searchInput.focus();
  }
});

themeToggle.addEventListener("click", () => {
  document.body.classList.toggle("dark");
  const dark = document.body.classList.contains("dark");
  localStorage.setItem("kickoff-theme", dark ? "dark" : "light");
  showToast(dark ? "Da bat che do toi" : "Da bat che do sang");
});

if (localStorage.getItem("kickoff-theme") === "dark") document.body.classList.add("dark");

navItems.forEach((item) => {
  item.addEventListener("click", () => {
    navItems.forEach((nav) => nav.classList.remove("active"));
    item.classList.add("active");
    const title = item.querySelector("span")?.textContent || "Trang chu";
    document.getElementById("viewTitle").textContent = title === "Trang chu" ? "Chao buoi sang" : title;
  });
});

document.querySelector(".follow-button").addEventListener("click", (event) => {
  event.currentTarget.classList.toggle("active");
  showToast(event.currentTarget.classList.contains("active") ? "Da theo doi tran dau" : "Da bo theo doi");
});

document.getElementById("watchButton").addEventListener("click", () => {
  const matchId = document.getElementById("liveMatch").dataset.matchId;
  if (matchId) openMatch(matchId);
});

document.getElementById("closeDialog").addEventListener("click", () => matchDialog.close());
matchDialog.addEventListener("click", (event) => {
  if (event.target === matchDialog) matchDialog.close();
});

document.getElementById("previousDate").addEventListener("click", () => {
  selectedDate.setDate(selectedDate.getDate() - 1);
  loadMatches();
});

document.getElementById("nextDate").addEventListener("click", () => {
  selectedDate.setDate(selectedDate.getDate() + 1);
  loadMatches();
});

loadMatches();
window.setInterval(loadMatches, 60000);
