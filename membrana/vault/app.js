/* ==========================================================================
   0. CONFIGURACIÓN SUPABASE & DICCIONARIO ES / EN
   ========================================================================== */
const MEMBRANA_CONFIG = {
  SUPABASE_URL: "https://wjelgbvmutdkyfagbgdl.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndqZWxnYnZtdXRka3lmYWdiZ2RsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1NDMwODQsImV4cCI6MjExMzExOTA4NH0.oH06sWyVvXkc1VQok43FqyaKHToMTic9uKifwmb2NKg"
};

const CORE_DIVISIONS = ["Eclipsed", "Kore", "Last Knights", "Divine Sorrow"];

const I18N = {
  es: {
    navHome: "Inicio",
    navQuests: "Misiones",
    navRosters: "Rosters",
    navProfile: "Perfil",
    navMyProfile: "MI PERFIL",
    vaultKicker: "BLANK ESPORTS // ARCHIVO OPERATIVO",
    vaultSubtitle: "Registro automático de novedades de Membrana, convocatorias oficiales de torneo, postulaciones a Tryouts y bóveda de replays.",
    tabNews: "NOVEDADES",
    tabTryouts: "TRYOUTS",
    tabGallery: "GALERÍA",
    filterAll: "TODO",
    filterCallups: "CONVOCATORIAS",
    filterRankUp: "ASCENSOS",
    filterQuests: "MISIONES",
    filterBounties: "CONTRATOS",
    filterMentions: "MIS MENCIONES",
    btnRefresh: "↻ ACTUALIZAR",
    btnNewCallup: "+ CONVOCAR TORNEO",
    sideTelemetry: "TELEMETRÍA DEL FEED",
    kpiEvents: "EVENTOS",
    kpiCallups: "TORNEOS",
    kpiPromos: "ASCENSOS",
    sideDivisions: "ESCUADRAS BLANK",
    sideAutoTitle: "REGISTRO AUTOMÁTICO",
    sideAutoDesc: "Cada misión completada, contrato semanal cerrado o ascenso de rango en Membrana se publica aquí al instante. Las convocatorias de torneo mencionan directamente a los jugadores citados y el equipo asignado.",
    tryoutsHeading: "TRYOUTS APPLICATION",
    tryoutsNote: "EVALUACIÓN DE PERFIL TÉCNICO • RESEÑA EN 48 HORAS",
    tryoutFormTitle: "// FICHA DE JUGADOR",
    requiredFields: "* CAMPOS OBLIGATORIOS",
    tryoutReqTitle: "REQUISITOS DEL SISTEMA",
    galleryHeading: "BÓVEDA DE REPLAYS"
  },
  en: {
    navHome: "Home",
    navQuests: "Quests",
    navRosters: "Rosters",
    navProfile: "Profile",
    navMyProfile: "MY PROFILE",
    vaultKicker: "BLANK ESPORTS // OPERATIONS ARCHIVE",
    vaultSubtitle: "Automated Membrana progress feed, official tournament call-ups, Tryouts applications, and replay vault.",
    tabNews: "UPDATES",
    tabTryouts: "TRYOUTS",
    tabGallery: "GALLERY",
    filterAll: "ALL",
    filterCallups: "CALL-UPS",
    filterRankUp: "RANK UPS",
    filterQuests: "QUESTS",
    filterBounties: "BOUNTIES",
    filterMentions: "MY MENTIONS",
    btnRefresh: "↻ REFRESH",
    btnNewCallup: "+ TOURNAMENT CALL-UP",
    sideTelemetry: "FEED TELEMETRY",
    kpiEvents: "EVENTS",
    kpiCallups: "TOURNAMENTS",
    kpiPromos: "RANK UPS",
    sideDivisions: "BLANK SQUADS",
    sideAutoTitle: "AUTO-DISPATCH",
    sideAutoDesc: "Every completed quest, weekly bounty, or Membrana rank promotion is logged here automatically. Tournament call-ups tag summoned players directly with their assigned squad.",
    tryoutsHeading: "TRYOUTS APPLICATION",
    tryoutsNote: "TECHNICAL PROFILE REVIEW • 48H RESPONSE",
    tryoutFormTitle: "// PLAYER DOSSIER",
    requiredFields: "* REQUIRED FIELDS",
    tryoutReqTitle: "SYSTEM REQUIREMENTS",
    galleryHeading: "REPLAY VAULT"
  }
};

/* ==========================================================================
   1. ESTADO GLOBAL Y CLIENTE SUPABASE
   ========================================================================== */
let client = null;
let realtimeChannel = null;
let toastTimer = null;

const state = {
  lang: "es",
  activeTab: "news",
  session: null,
  players: [],
  playersById: {},
  currentPlayer: null,
  isStaff: false,

  // [01] Novedades
  news: [],
  newsFilter: "ALL",
  callupSelectedIds: new Set(),

  // [04] Tryouts
  tryouts: [],
  tryoutStatusFilter: "ALL",

  // [05] Galería
  videos: [],
  likedVideoIds: new Set(),
  galleryFilter: "All",
  activeVideoId: null
};

function getEffectiveConfig() {
  const url = (localStorage.getItem("membrana_sb_url") || MEMBRANA_CONFIG.SUPABASE_URL).trim().replace(/\/+$/, "");
  const key = (localStorage.getItem("membrana_sb_key") || MEMBRANA_CONFIG.SUPABASE_ANON_KEY).trim();
  return { url, key };
}

function initSupabase() {
  if (!window.supabase?.createClient) return null;
  const cfg = getEffectiveConfig();
  return window.supabase.createClient(cfg.url, cfg.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
}

/* ==========================================================================
   2. UTILIDADES (XSS, FECHAS, URLS, TOAST, TRANSICIÓN SWEEP)
   ========================================================================== */
function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeHttpUrl(url) {
  const raw = String(url || "").trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  return "";
}

function isStaffPlayer(player) {
  if (!player) return false;
  return (
    Boolean(player.is_staff) ||
    String(player.division || "").trim().toUpperCase() === "STAFF" ||
    String(player.staff_role || "").trim().length > 0
  );
}

function formatRelativeTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  const es = state.lang === "es";

  if (diffSec < 60) return es ? "AHORA" : "JUST NOW";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return es ? `HACE ${mins}M` : `${mins}M AGO`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return es ? `HACE ${hrs}H` : `${hrs}H AGO`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return es ? `HACE ${days}D` : `${days}D AGO`;

  return date.toLocaleDateString(es ? "es-MX" : "en-US", {
    day: "2-digit",
    month: "short"
  }).toUpperCase();
}

function showToast(msg) {
  const el = document.getElementById("vaultToast");
  const txt = document.getElementById("vaultToastText");
  if (!el || !txt) return;
  txt.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
}

function setFeedback(elId, msg, type = "") {
  const el = document.getElementById(elId);
  if (!el) return;
  el.className = "feedback-box";
  if (!msg) {
    el.textContent = "";
    return;
  }
  el.textContent = msg;
  el.classList.add("show");
  if (type) el.classList.add(type);
}

function navigateWithSweep(href, label = "MEMBRANA // CARGANDO") {
  const sweep = document.getElementById("pageSweep");
  if (!sweep) {
    window.location.href = href;
    return;
  }
  sweep.textContent = label;
  sweep.style.transform = "translateX(-100%)";
  sweep.classList.add("is-leaving");
  void sweep.offsetWidth;
  sweep.style.transform = "translateX(0)";
  setTimeout(() => {
    window.location.href = href;
  }, 290);
}

function bindSweepLinks(root = document) {
  root.querySelectorAll("a[data-sweep-link]").forEach(a => {
    if (a.dataset.sweepBound === "1") return;
    a.dataset.sweepBound = "1";
    a.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      const href = a.getAttribute("href");
      if (!href || href.startsWith("#") || a.target === "_blank") return;
      e.preventDefault();
      const label = href.includes("perfil")
        ? "MEMBRANA // PERFIL"
        : "MEMBRANA // BLANK";
      navigateWithSweep(href, label);
    });
  });
}

/* ==========================================================================
   3. CARGA DE DATOS DESDE SUPABASE
   ========================================================================== */
async function loadAuthAndPlayers() {
  if (!client) return;

  const [sessionRes, playersRes] = await Promise.all([
    client.auth.getSession(),
    client
      .from("players")
      .select("id, user_id, riot_name, riot_tag, division, role, staff_role, is_staff, membrana_rank, avatar_url, discord_username, active")
      .eq("active", true)
      .order("riot_name", { ascending: true })
  ]);

  state.session = sessionRes?.data?.session || null;

  const list = Array.isArray(playersRes?.data) ? playersRes.data : [];
  state.players = list;
  state.playersById = {};
  list.forEach(p => {
    state.playersById[String(p.id)] = p;
  });

  if (state.session?.user) {
    const uid = state.session.user.id;
    let me = list.find(p => p.user_id === uid) || null;
    if (!me) {
      const { data } = await client
        .from("players")
        .select("id, user_id, riot_name, riot_tag, division, role, staff_role, is_staff, membrana_rank, avatar_url, discord_username, active")
        .eq("user_id", uid)
        .maybeSingle();
      if (data) {
        me = data;
        state.playersById[String(data.id)] = data;
      }
    }
    state.currentPlayer = me;
    state.isStaff = isStaffPlayer(me);
  } else {
    state.currentPlayer = null;
    state.isStaff = false;
  }

  updateSessionUI();
  renderDivisionCounts();
}

async function loadVaultNews() {
  if (!client) return;
  const { data, error } = await client
    .from("vault_news")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(60);

  if (!error && Array.isArray(data)) {
    state.news = data;
  }
  renderNewsFeed();
}

async function loadTryoutApplications() {
  if (!client || !state.session?.user) {
    state.tryouts = [];
    renderTryoutApplications();
    return;
  }

  const { data, error } = await client
    .from("tryout_applications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  if (!error && Array.isArray(data)) {
    state.tryouts = data;
  }
  renderTryoutApplications();
}

async function loadVaultVideos() {
  if (!client) return;

  const reqs = [
    client
      .from("vault_videos")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(60)
  ];

  if (state.session?.user) {
    reqs.push(
      client
        .from("vault_video_likes")
        .select("video_id")
        .eq("user_id", state.session.user.id)
    );
  }

  const [vidRes, likeRes] = await Promise.all(reqs);

  if (!vidRes?.error && Array.isArray(vidRes.data)) {
    state.videos = vidRes.data;
  }
  state.likedVideoIds = new Set(
    (!likeRes?.error && Array.isArray(likeRes?.data))
      ? likeRes.data.map(r => String(r.video_id))
      : []
  );

  renderGallery();
}

function subscribeRealtimeNews() {
  if (!client || realtimeChannel) return;
  try {
    realtimeChannel = client
      .channel("vault-news-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "vault_news" },
        () => {
          loadVaultNews();
        }
      )
      .subscribe();
  } catch (_) {
    // Fallback silencioso: el botón Actualizar siempre funciona
  }
}

/* ==========================================================================
   4. INTERFAZ DE SESIÓN, IDIOMA Y PESTAÑAS
   ========================================================================== */
function applyTranslations() {
  const dict = I18N[state.lang] || I18N.es;
  document.querySelectorAll("[data-i18n]").forEach(el => {
    const key = el.getAttribute("data-i18n");
    if (dict[key]) el.textContent = dict[key];
  });
}

function updateSessionUI() {
  const es = state.lang === "es";
  const badge = document.getElementById("vaultSessionBadge");
  const myProfileBtn = document.getElementById("myProfileNavBtn");
  const callupBtn = document.getElementById("openCallupModalBtn");
  const mentionsBtn = document.getElementById("filterMentionsBtn");

  if (myProfileBtn) {
    myProfileBtn.style.display = state.session?.user ? "inline-flex" : "none";
  }

  if (callupBtn) {
    callupBtn.style.display = state.isStaff ? "inline-flex" : "none";
  }

  if (mentionsBtn) {
    mentionsBtn.style.display = state.currentPlayer ? "inline-flex" : "none";
  }

  if (badge) {
    badge.classList.toggle("is-staff", state.isStaff);
    if (state.isStaff) {
      const role = String(state.currentPlayer?.staff_role || "STAFF").toUpperCase();
      badge.textContent = `${role} // ${state.currentPlayer?.riot_name || "BLANK"}`;
    } else if (state.currentPlayer) {
      badge.textContent = `${state.currentPlayer.riot_name}#${state.currentPlayer.riot_tag}`;
    } else if (state.session?.user) {
      badge.textContent = es ? "SESIÓN DISCORD ACTIVA" : "DISCORD SESSION ACTIVE";
    } else {
      badge.textContent = es ? "MODO VISITANTE" : "GUEST MODE";
    }
  }

  // Autocompletado amigable en Tryouts y Subir Video
  if (state.currentPlayer) {
    const summonerInput = document.getElementById("summonerName");
    const discordInput = document.getElementById("discordContact");
    const uploaderInput = document.getElementById("vidUploader");
    const teamSelect = document.getElementById("vidTeam");

    if (summonerInput && !summonerInput.value) {
      summonerInput.value = `${state.currentPlayer.riot_name}#${state.currentPlayer.riot_tag}`;
    }
    if (discordInput && !discordInput.value && state.currentPlayer.discord_username) {
      discordInput.value = `@${state.currentPlayer.discord_username}`;
    }
    if (uploaderInput && !uploaderInput.value) {
      uploaderInput.value = `${state.currentPlayer.riot_name}#${state.currentPlayer.riot_tag}`;
    }
    if (teamSelect && state.currentPlayer.division) {
      const opt = Array.from(teamSelect.options).find(
        o => o.value.toLowerCase() === String(state.currentPlayer.division).toLowerCase()
      );
      if (opt) teamSelect.value = opt.value;
    }
  }
}

function renderDivisionCounts() {
  const container = document.getElementById("divisionRosterCounts");
  if (!container) return;
  const es = state.lang === "es";

  const counts = {};
  CORE_DIVISIONS.forEach(d => (counts[d.toLowerCase()] = 0));
  state.players.forEach(p => {
    const k = String(p.division || "").trim().toLowerCase();
    if (counts[k] !== undefined) counts[k] += 1;
  });

  container.innerHTML = CORE_DIVISIONS.map(div => {
    const n = counts[div.toLowerCase()] || 0;
    return `
      <div class="division-row">
        <span>${esc(div.toUpperCase())}</span>
        <span class="div-count">${n} ${es ? "ACTIVOS" : "ACTIVE"}</span>
      </div>
    `;
  }).join("");
}

function switchVaultTab(tab, updateUrl = true) {
  const valid = ["news", "tryouts", "gallery"];
  const target = valid.includes(tab) ? tab : "news";
  state.activeTab = target;

  document.querySelectorAll("[data-vault-tab]").forEach(btn => {
    const isActive = btn.getAttribute("data-vault-tab") === target;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", isActive ? "true" : "false");
  });

  valid.forEach(name => {
    const panel = document.getElementById(`panel-${name}`);
    if (panel) panel.classList.toggle("active", name === target);
  });

  if (updateUrl) {
    try {
      const url = new URL(window.location.href);
      url.hash = target;
      window.history.replaceState(null, "", url.toString());
    } catch (_) {}
  }
}

/* ==========================================================================
   5. PESTAÑA 1: [01] NOVEDADES + CONVOCATORIAS DE TORNEO
   ========================================================================== */
function getEventMeta(type) {
  const es = state.lang === "es";
  switch (type) {
    case "TOURNAMENT_CALLUP":
      return { label: es ? "CONVOCATORIA TORNEO" : "TOURNAMENT CALL-UP", cls: "type-callup" };
    case "RANK_UP":
      return { label: es ? "ASCENSO DE RANGO" : "RANK PROMOTION", cls: "type-rank" };
    case "BOUNTY_COMPLETED":
      return { label: es ? "CONTRATO SEMANAL" : "WEEKLY BOUNTY", cls: "type-bounty" };
    case "QUEST_COMPLETED":
      return { label: es ? "MISIÓN COMPLETADA" : "QUEST COMPLETED", cls: "" };
    default:
      return { label: es ? "AVISO BLANK" : "BLANK NOTICE", cls: "" };
  }
}

function resolveMentionedPlayers(newsItem) {
  const result = [];
  const seen = new Set();

  // Primero usamos metadata.roster si viene en una convocatoria de torneo
  const roster = Array.isArray(newsItem?.metadata?.roster) ? newsItem.metadata.roster : [];
  roster.forEach(r => {
    const id = String(r.id || "");
    if (!id || seen.has(id)) return;
    seen.add(id);
    const live = state.playersById[id] || {};
    result.push({
      id,
      riot_name: live.riot_name || r.riot_name || "Jugador",
      riot_tag: live.riot_tag || r.riot_tag || "",
      role: live.role || r.role || "",
      avatar_url: live.avatar_url || r.avatar_url || ""
    });
  });

  // Luego completamos con mentioned_player_ids (eventos automáticos)
  const ids = Array.isArray(newsItem?.mentioned_player_ids) ? newsItem.mentioned_player_ids : [];
  ids.forEach(rawId => {
    const id = String(rawId || "");
    if (!id || seen.has(id)) return;
    seen.add(id);
    const live = state.playersById[id];
    const meta = newsItem.metadata || {};
    result.push({
      id,
      riot_name: live?.riot_name || meta.riot_name || "Jugador",
      riot_tag: live?.riot_tag || meta.riot_tag || "",
      role: live?.role || "",
      avatar_url: live?.avatar_url || meta.avatar_url || ""
    });
  });

  return result;
}

function renderMyCallupBanner() {
  const banner = document.getElementById("myCallupBanner");
  if (!banner) return;

  const myId = state.currentPlayer ? String(state.currentPlayer.id) : null;
  if (!myId) {
    banner.style.display = "none";
    return;
  }

  const latestCallup = state.news.find(n =>
    n.event_type === "TOURNAMENT_CALLUP" &&
    Array.isArray(n.mentioned_player_ids) &&
    n.mentioned_player_ids.map(String).includes(myId)
  );

  if (!latestCallup) {
    banner.style.display = "none";
    return;
  }

  const es = state.lang === "es";
  banner.style.display = "flex";
  banner.innerHTML = `
    <div class="callup-alert-left">
      <span class="callup-alert-kicker">
        <span class="live-dot"></span>
        <span>${es ? "HAS SIDO CONVOCADO A TORNEO" : "YOU HAVE BEEN SUMMONED FOR A TOURNAMENT"}</span>
      </span>
      <div class="callup-alert-title">
        ${esc(latestCallup.tournament_name || latestCallup.title)} · ${es ? "EQUIPO" : "SQUAD"}: ${esc(latestCallup.team_name || "BLANK")}
      </div>
      <div class="callup-alert-sub">
        ${latestCallup.event_date ? `${esc(latestCallup.event_date)} · ` : ""}${esc(latestCallup.summary || "")}
      </div>
    </div>
    <button type="button" class="btn-outline btn-sm" id="jumpToMyMentionsBtn">
      ${es ? "VER MIS CONVOCATORIAS ▾" : "VIEW MY CALL-UPS ▾"}
    </button>
  `;

  document.getElementById("jumpToMyMentionsBtn")?.addEventListener("click", () => {
    setNewsFilter("MENTIONS");
  });
}

function setNewsFilter(filter) {
  state.newsFilter = filter;
  document.querySelectorAll("[data-news-filter]").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-news-filter") === filter);
  });
  renderNewsFeed();
}

function renderNewsFeed() {
  const feed = document.getElementById("newsFeed");
  if (!feed) return;
  const es = state.lang === "es";

  const totalNews = state.news.length;
  const totalCallups = state.news.filter(n => n.event_type === "TOURNAMENT_CALLUP").length;
  const totalRankUps = state.news.filter(n => n.event_type === "RANK_UP").length;

  document.getElementById("tabCountNews").textContent = String(totalNews);
  document.getElementById("kpiTotalNews").textContent = String(totalNews);
  document.getElementById("kpiCallups").textContent = String(totalCallups);
  document.getElementById("kpiRankUps").textContent = String(totalRankUps);

  renderMyCallupBanner();

  const myId = state.currentPlayer ? String(state.currentPlayer.id) : null;
  const filtered = state.news.filter(item => {
    if (state.newsFilter === "ALL") return true;
    if (state.newsFilter === "MENTIONS") {
      return Boolean(myId) && Array.isArray(item.mentioned_player_ids) && item.mentioned_player_ids.map(String).includes(myId);
    }
    return item.event_type === state.newsFilter;
  });

  if (!filtered.length) {
    feed.innerHTML = `
      <div class="empty-card">
        <div class="empty-kicker">// FEED VACÍO</div>
        <div class="empty-title">${es ? "SIN NOVEDADES EN ESTA CATEGORÍA" : "NO UPDATES IN THIS CATEGORY"}</div>
        <p class="empty-desc">
          ${es
            ? "Cuando un jugador complete una misión, suba de rango o el Staff publique una convocatoria de torneo, aparecerá aquí automáticamente."
            : "Whenever a player completes a quest, ranks up, or Staff publishes a tournament call-up, it will appear here automatically."}
        </p>
      </div>
    `;
    return;
  }

  feed.innerHTML = filtered.map(item => {
    const meta = getEventMeta(item.event_type);
    const isCallup = item.event_type === "TOURNAMENT_CALLUP";
    const mentioned = resolveMentionedPlayers(item);
    const isMeMentioned = Boolean(myId) && mentioned.some(m => m.id === myId);

    const mentionLabel = isCallup
      ? `${es ? "CONVOCADOS PARA" : "ROSTER FOR"} ${item.team_name || "BLANK"}`
      : (es ? "PROTAGONISTA" : "PLAYER");

    const mentionsHtml = mentioned.length
      ? `
        <div class="news-mentions-wrap">
          <span class="news-mentions-label">${esc(mentionLabel)}</span>
          <div class="mention-chips">
            ${mentioned.map(m => `
              <a
                href="../perfil/?player=${encodeURIComponent(m.id)}"
                class="mention-chip ${m.id === myId ? "is-self" : ""}"
                data-sweep-link
                title="${esc(es ? "Abrir perfil en Membrana" : "Open Membrana profile")}"
              >
                ${m.avatar_url ? `<img src="${esc(m.avatar_url)}" alt="" class="mention-avatar" onerror="this.style.display='none'" />` : ""}
                <span>@${esc(m.riot_name)}</span>
                ${m.role ? `<span class="mention-role">${esc(m.role)}</span>` : ""}
              </a>
            `).join("")}
          </div>
        </div>
      `
      : "";

    return `
      <article class="news-card ${isCallup ? "is-callup" : ""} ${isMeMentioned ? "is-mentioned" : ""}">
        <div class="news-card-top">
          <div class="news-badges">
            <span class="news-type-tag ${meta.cls}">${esc(meta.label)}</span>
            ${item.team_name ? `<span class="news-team-tag">${esc(item.team_name)}</span>` : ""}
            ${item.event_date ? `<span class="news-date-pill">${esc(item.event_date)}</span>` : ""}
            ${isMeMentioned ? `<span class="news-type-tag type-callup">${es ? "TE MENCIONARON" : "MENTIONED YOU"}</span>` : ""}
          </div>
          <div class="news-top-right">
            <span class="news-time">${esc(formatRelativeTime(item.created_at))}</span>
            ${state.isStaff ? `<button type="button" class="news-delete-btn" data-delete-news="${esc(item.id)}" title="${es ? "Eliminar novedad" : "Delete update"}">✕</button>` : ""}
          </div>
        </div>

        <h3 class="news-title">${esc(item.title)}</h3>
        ${item.summary ? `<p class="news-summary">${esc(item.summary)}</p>` : ""}
        ${mentionsHtml}
      </article>
    `;
  }).join("");

  bindSweepLinks(feed);

  feed.querySelectorAll("[data-delete-news]").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (!client || !state.isStaff) return;
      const newsId = btn.getAttribute("data-delete-news");
      btn.disabled = true;
      const { data, error } = await client.rpc("delete_vault_news", { p_news_id: newsId });
      if (error || !data?.ok) {
        btn.disabled = false;
        showToast(data?.error || error?.message || "ERROR AL ELIMINAR");
        return;
      }
      state.news = state.news.filter(n => String(n.id) !== String(newsId));
      renderNewsFeed();
      showToast(es ? "NOVEDAD ELIMINADA" : "UPDATE DELETED");
    });
  });
}

/* Modal: Convocatoria de Torneo (Staff / CEO) */
function openCallupModal() {
  if (!state.isStaff) return;
  const ov = document.getElementById("callupModalOverlay");
  if (!ov) return;

  state.callupSelectedIds = new Set();
  document.getElementById("callupForm")?.reset();
  document.getElementById("callupPlayerSearch").value = "";
  document.getElementById("callupRosterFilter").value = "ALL";
  setFeedback("callupStatusMsg", "");
  renderCallupPlayersGrid();
  ov.classList.add("is-open");
  ov.setAttribute("aria-hidden", "false");
}

function closeCallupModal() {
  const ov = document.getElementById("callupModalOverlay");
  if (!ov) return;
  ov.classList.remove("is-open");
  ov.setAttribute("aria-hidden", "true");
}

function renderCallupPlayersGrid() {
  const grid = document.getElementById("callupPlayersGrid");
  const countEl = document.getElementById("callupSelectedCount");
  if (!grid || !countEl) return;

  const q = (document.getElementById("callupPlayerSearch")?.value || "").trim().toLowerCase();
  const divFilter = document.getElementById("callupRosterFilter")?.value || "ALL";

  countEl.textContent = `${state.callupSelectedIds.size} seleccionados`;

  const filtered = state.players.filter(p => {
    const matchDiv = divFilter === "ALL" || String(p.division || "").toLowerCase() === divFilter.toLowerCase();
    const text = `${p.riot_name || ""} ${p.riot_tag || ""} ${p.role || ""} ${p.division || ""}`.toLowerCase();
    const matchQ = !q || text.includes(q);
    return matchDiv && matchQ;
  });

  if (!filtered.length) {
    grid.innerHTML = `<div class="preview-empty col-span-full" style="padding:12px;">Sin jugadores con ese filtro.</div>`;
    return;
  }

  grid.innerHTML = filtered.map(p => {
    const id = String(p.id);
    const selected = state.callupSelectedIds.has(id);
    return `
      <button type="button" class="callup-pick-btn ${selected ? "selected" : ""}" data-toggle-callup-player="${esc(id)}">
        <div class="callup-pick-info">
          <span class="callup-pick-name">${esc(p.riot_name)}</span>
          <span class="callup-pick-sub">${esc(p.division || "BLANK")} · ${esc(p.role || "FLEX")}</span>
        </div>
        <span class="callup-pick-check">${selected ? "✓" : "+"}</span>
      </button>
    `;
  }).join("");

  grid.querySelectorAll("[data-toggle-callup-player]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-toggle-callup-player");
      if (state.callupSelectedIds.has(id)) state.callupSelectedIds.delete(id);
      else state.callupSelectedIds.add(id);
      renderCallupPlayersGrid();
    });
  });
}

async function handleCallupSubmit(e) {
  e.preventDefault();
  if (!client || !state.isStaff) return;

  const tournament = document.getElementById("callupTournament").value.trim();
  const team = document.getElementById("callupTeam").value.trim();
  const dateStr = document.getElementById("callupDate").value.trim();
  const notes = document.getElementById("callupNotes").value.trim();
  const playerIds = Array.from(state.callupSelectedIds);

  if (!playerIds.length) {
    setFeedback("callupStatusMsg", "Selecciona al menos un jugador convocado.", "error");
    return;
  }

  const btn = document.getElementById("callupSubmitBtn");
  btn.disabled = true;
  setFeedback("callupStatusMsg", "Publicando convocatoria...");

  const { data, error } = await client.rpc("publish_tournament_callup", {
    p_tournament_name: tournament,
    p_team_name: team,
    p_player_ids: playerIds,
    p_event_date: dateStr || null,
    p_notes: notes || null
  });

  btn.disabled = false;
  if (error || !data?.ok) {
    setFeedback("callupStatusMsg", data?.error || error?.message || "No se pudo publicar la convocatoria.", "error");
    return;
  }

  closeCallupModal();
  await loadVaultNews();
  showToast(`CONVOCATORIA PUBLICADA (${team.toUpperCase()})`);
}

/* ==========================================================================
   6. PESTAÑA 2: [04] TRYOUTS
   ========================================================================== */
async function handleTryoutSubmit(e) {
  e.preventDefault();
  if (!client) return;

  const summoner = document.getElementById("summonerName").value.trim();
  const peak = document.getElementById("peakElo").value.trim();
  const opgg = document.getElementById("opggUrl").value.trim();
  const role = document.getElementById("roleSelect").value.trim();
  const exp = document.getElementById("expSelect").value.trim();
  const targetTeam = document.getElementById("targetTeamSelect").value.trim();
  const discord = document.getElementById("discordContact").value.trim();
  const comments = document.getElementById("comments").value.trim();

  const btn = document.getElementById("tryoutSubmitBtn");
  btn.disabled = true;
  setFeedback("tryoutFeedback", "Registrando ficha en Membrana...");

  const { data, error } = await client.rpc("submit_tryout_application", {
    p_summoner_name: summoner,
    p_peak_elo: peak,
    p_opgg_url: opgg,
    p_role: role,
    p_experience: exp,
    p_target_team: targetTeam || null,
    p_discord_contact: discord || null,
    p_comments: comments || null
  });

  btn.disabled = false;
  if (error || !data?.ok) {
    setFeedback("tryoutFeedback", data?.error || error?.message || "No se pudo enviar la postulación.", "error");
    return;
  }

  const timeNow = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  document.getElementById("submissionTime").textContent = timeNow;
  document.getElementById("submittedContent").className = "preview-filled";
  document.getElementById("submittedContent").innerHTML = `
    <div><strong>${esc(summoner)}</strong> [${esc(role.toUpperCase())}]</div>
    <div>Peak: ${esc(peak)} · Exp: ${esc(exp)}</div>
    <div>Escuadra: ${esc(targetTeam || "Evaluación General")}</div>
    <div style="word-break:break-all; color:var(--ink-muted); font-size:10px;">${esc(opgg)}</div>
    ${comments ? `<div style="margin-top:4px; color:var(--ink-muted);">${esc(comments)}</div>` : ""}
  `;

  document.getElementById("tryoutForm").reset();
  setFeedback("tryoutFeedback", "✓ Postulación registrada en la base de datos de Membrana. El Staff revisará tu perfil en menos de 48 horas.", "success");
  showToast(`FICHA REGISTRADA: ${summoner}`);

  if (state.session?.user) {
    await loadTryoutApplications();
  }
}

function renderTryoutApplications() {
  const section = document.getElementById("tryoutApplicationsSection");
  const listEl = document.getElementById("tryoutApplicationsList");
  const filtersEl = document.getElementById("tryoutStatusFilters");
  const headingEl = document.getElementById("tryoutListHeading");
  const kickerEl = document.getElementById("tryoutListKicker");
  const tabCountEl = document.getElementById("tabCountTryouts");
  if (!section || !listEl) return;

  const es = state.lang === "es";

  if (!state.session?.user || (!state.isStaff && state.tryouts.length === 0)) {
    section.style.display = "none";
    if (tabCountEl) tabCountEl.style.display = "none";
    return;
  }

  section.style.display = "flex";
  if (filtersEl) filtersEl.style.display = state.isStaff ? "flex" : "none";

  if (state.isStaff) {
    const pendingCount = state.tryouts.filter(t => t.status === "PENDING").length;
    kickerEl.textContent = "// CONSOLA DE RECLUTAMIENTO STAFF";
    headingEl.textContent = es
      ? `POSTULACIONES RECIBIDAS (${state.tryouts.length})`
      : `APPLICATIONS RECEIVED (${state.tryouts.length})`;
    if (tabCountEl) {
      tabCountEl.textContent = String(pendingCount > 0 ? pendingCount : state.tryouts.length);
      tabCountEl.style.display = "inline-block";
    }
  } else {
    kickerEl.textContent = "// TU HISTORIAL";
    headingEl.textContent = es ? "MIS POSTULACIONES" : "MY APPLICATIONS";
    if (tabCountEl) tabCountEl.style.display = "none";
  }

  const filtered = state.tryouts.filter(app =>
    !state.isStaff || state.tryoutStatusFilter === "ALL" || app.status === state.tryoutStatusFilter
  );

  if (!filtered.length) {
    listEl.innerHTML = `
      <div class="empty-card col-span-full">
        <div class="empty-kicker">// TRYOUTS</div>
        <div class="empty-title">${es ? "SIN POSTULACIONES EN ESTE ESTADO" : "NO APPLICATIONS IN THIS STATUS"}</div>
      </div>
    `;
    return;
  }

  const statusLabels = {
    PENDING: es ? "PENDIENTE" : "PENDING",
    REVIEWING: es ? "EN REVISIÓN" : "REVIEWING",
    ACCEPTED: es ? "ACEPTADO" : "ACCEPTED",
    REJECTED: es ? "DESCARTADO" : "REJECTED"
  };

  listEl.innerHTML = filtered.map(app => {
    const opggHref = safeHttpUrl(app.opgg_url);
    return `
      <article class="tryout-record-card">
        <div class="tryout-rec-top">
          <div>
            <div class="tryout-rec-name">${esc(app.summoner_name)}</div>
            <div class="news-time">${esc(formatRelativeTime(app.created_at))}${app.discord_contact ? ` · ${esc(app.discord_contact)}` : ""}</div>
          </div>
          <span class="tryout-status-badge status-${esc(app.status)}">${esc(statusLabels[app.status] || app.status)}</span>
        </div>

        <div class="tryout-rec-meta">
          <span class="tryout-meta-tag">${esc(app.role)}</span>
          <span class="tryout-meta-tag">${esc(app.peak_elo)}</span>
          <span class="tryout-meta-tag">${esc(app.experience)}</span>
          ${app.target_team ? `<span class="tryout-meta-tag">${esc(app.target_team)}</span>` : ""}
        </div>

        ${app.comments ? `<p class="news-summary">${esc(app.comments)}</p>` : ""}

        <div class="tryout-rec-foot">
          ${opggHref
            ? `<a href="${esc(opggHref)}" target="_blank" rel="noopener noreferrer" class="btn-outline btn-sm">VER OP.GG / LOG ↗</a>`
            : `<span class="news-time">Sin enlace válido</span>`}
          ${state.isStaff ? `
            <select class="tryout-status-select" data-tryout-status-id="${esc(app.id)}" aria-label="Estado de postulación">
              <option value="PENDING" ${app.status === "PENDING" ? "selected" : ""}>PENDIENTE</option>
              <option value="REVIEWING" ${app.status === "REVIEWING" ? "selected" : ""}>EN REVISIÓN</option>
              <option value="ACCEPTED" ${app.status === "ACCEPTED" ? "selected" : ""}>ACEPTADO</option>
              <option value="REJECTED" ${app.status === "REJECTED" ? "selected" : ""}>DESCARTADO</option>
            </select>
          ` : ""}
        </div>
      </article>
    `;
  }).join("");

  listEl.querySelectorAll("[data-tryout-status-id]").forEach(sel => {
    sel.addEventListener("change", async () => {
      if (!client || !state.isStaff) return;
      const appId = sel.getAttribute("data-tryout-status-id");
      const nextStatus = sel.value;
      sel.disabled = true;
      const { data, error } = await client.rpc("update_tryout_status", {
        p_application_id: appId,
        p_status: nextStatus
      });
      sel.disabled = false;
      if (error || !data?.ok) {
        showToast(data?.error || error?.message || "ERROR AL ACTUALIZAR");
        await loadTryoutApplications();
        return;
      }
      const target = state.tryouts.find(a => String(a.id) === String(appId));
      if (target) target.status = nextStatus;
      renderTryoutApplications();
      showToast(`ESTADO ACTUALIZADO: ${nextStatus}`);
    });
  });
}

/* ==========================================================================
   7. PESTAÑA 3: [05] GALERÍA DE REPLAYS
   ========================================================================== */
function renderGallery() {
  const grid = document.getElementById("videoGrid");
  if (!grid) return;
  const es = state.lang === "es";

  document.getElementById("tabCountGallery").textContent = String(state.videos.length);

  const filtered = state.videos.filter(v =>
    state.galleryFilter === "All" || v.category === state.galleryFilter
  );

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="empty-card col-span-full">
        <div class="empty-kicker">// BÓVEDA VACÍA</div>
        <div class="empty-title">${es ? "NO HAY REPLAYS PUBLICADOS" : "NO REPLAYS PUBLISHED YET"}</div>
        <p class="empty-desc">
          ${es
            ? "Usa el botón «+ SUBIR REPLAY» para agregar el primer highlight o VOD de scrim en Membrana."
            : "Use the «+ SUBIR REPLAY» button to publish the first highlight or scrim VOD."}
        </p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered.map(vid => {
    const liked = state.likedVideoIds.has(String(vid.id));
    const thumb = safeHttpUrl(vid.thumbnail_url);
    return `
      <article class="video-card" data-open-video="${esc(vid.id)}" tabindex="0" role="button">
        <div class="video-thumb-wrap">
          ${thumb
            ? `<img src="${esc(thumb)}" alt="${esc(vid.title)}" class="video-thumb" loading="lazy" onerror="this.remove()" />`
            : `<div class="video-thumb-fallback">${esc(vid.title)}</div>`}
          <span class="video-cat-badge">${esc(vid.category)}</span>
          ${vid.team_name ? `<span class="video-team-badge">${esc(vid.team_name)}</span>` : ""}
          <span class="video-play-chip">▶ VER</span>
        </div>

        <div class="video-body">
          <h3 class="video-title">${esc(vid.title)}</h3>
          <span class="video-uploader">${esc(vid.uploader_name)} · ${esc(formatRelativeTime(vid.created_at))}</span>
        </div>

        <div class="video-foot">
          <span>REPLAY ↗</span>
          <span>${liked ? "♥" : "♡"} ${Number(vid.likes_count) || 0}</span>
        </div>
      </article>
    `;
  }).join("");

  grid.querySelectorAll("[data-open-video]").forEach(card => {
    const open = () => openVideoPlayer(card.getAttribute("data-open-video"));
    card.addEventListener("click", open);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open();
      }
    });
  });
}

function openUploadVideoModal() {
  const ov = document.getElementById("uploadVideoModalOverlay");
  if (!ov) return;
  setFeedback("uploadVideoStatus", "");

  if (!state.session?.user) {
    setFeedback(
      "uploadVideoStatus",
      "Inicia sesión con Discord en Membrana para publicar replays en la bóveda.",
      "error"
    );
    document.getElementById("uploadVideoSubmitBtn").disabled = true;
  } else {
    document.getElementById("uploadVideoSubmitBtn").disabled = false;
  }

  ov.classList.add("is-open");
  ov.setAttribute("aria-hidden", "false");
}

function closeUploadVideoModal() {
  const ov = document.getElementById("uploadVideoModalOverlay");
  if (!ov) return;
  ov.classList.remove("is-open");
  ov.setAttribute("aria-hidden", "true");
}

async function handleVideoUpload(e) {
  e.preventDefault();
  if (!client || !state.session?.user) return;

  const title = document.getElementById("vidTitle").value.trim();
  const category = document.getElementById("vidCategory").value;
  const team = document.getElementById("vidTeam").value;
  const uploader = document.getElementById("vidUploader").value.trim();
  const url = document.getElementById("vidUrl").value.trim();

  const btn = document.getElementById("uploadVideoSubmitBtn");
  btn.disabled = true;
  setFeedback("uploadVideoStatus", "Publicando replay en Membrana...");

  const { data, error } = await client.rpc("publish_vault_video", {
    p_title: title,
    p_category: category,
    p_uploader_name: uploader,
    p_video_url: url,
    p_team_name: team || null
  });

  btn.disabled = false;
  if (error || !data?.ok) {
    setFeedback("uploadVideoStatus", data?.error || error?.message || "No se pudo publicar el clip.", "error");
    return;
  }

  document.getElementById("uploadVideoForm").reset();
  updateSessionUI();
  closeUploadVideoModal();
  await loadVaultVideos();
  showToast("REPLAY PUBLICADO EN LA BÓVEDA");
}

function openVideoPlayer(videoId) {
  const vid = state.videos.find(v => String(v.id) === String(videoId));
  const ov = document.getElementById("videoPlayerModalOverlay");
  if (!vid || !ov) return;

  state.activeVideoId = String(vid.id);

  document.getElementById("modalVidMeta").textContent = `${vid.category}${vid.team_name ? ` // ${vid.team_name}` : ""}`;
  document.getElementById("modalVidTitle").textContent = vid.title;
  document.getElementById("modalVidUploader").textContent = `AUTOR: ${vid.uploader_name}`;
  document.getElementById("likeVideoCount").textContent = String(Number(vid.likes_count) || 0);

  const canDelete = Boolean(
    state.isStaff ||
    (state.session?.user && vid.user_id && vid.user_id === state.session.user.id)
  );
  const delBtn = document.getElementById("deleteVideoBtn");
  if (delBtn) delBtn.style.display = canDelete ? "inline-flex" : "none";

  const container = document.getElementById("playerContainer");
  const safeEmbed = safeHttpUrl(vid.embed_url || vid.video_url);

  if (safeEmbed.includes("youtube.com/embed/")) {
    container.innerHTML = `
      <iframe
        src="${esc(safeEmbed)}"
        title="${esc(vid.title)}"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowfullscreen
      ></iframe>
    `;
  } else if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(safeEmbed)) {
    container.innerHTML = `
      <video src="${esc(safeEmbed)}" controls autoplay playsinline></video>
    `;
  } else if (safeEmbed) {
    container.innerHTML = `
      <div style="width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#fff;padding:24px;text-align:center;">
        <div style="font-size:11px;opacity:0.75;">ESTE ENLACE SE ABRE EN SU PLATAFORMA DE ORIGEN</div>
        <a href="${esc(safeEmbed)}" target="_blank" rel="noopener noreferrer" class="btn-outline" style="background:#fff;color:#0a0a0a;">ABRIR VIDEO EXTERNO ↗</a>
      </div>
    `;
  } else {
    container.innerHTML = "";
  }

  ov.classList.add("is-open");
  ov.setAttribute("aria-hidden", "false");
}

function closeVideoPlayer() {
  const ov = document.getElementById("videoPlayerModalOverlay");
  const container = document.getElementById("playerContainer");
  if (ov) {
    ov.classList.remove("is-open");
    ov.setAttribute("aria-hidden", "true");
  }
  if (container) container.innerHTML = "";
  state.activeVideoId = null;
}

async function handleToggleVideoLike() {
  if (!client || !state.activeVideoId) return;
  if (!state.session?.user) {
    showToast("INICIA SESIÓN CON DISCORD PARA DAR LIKE");
    return;
  }

  const btn = document.getElementById("likeVideoBtn");
  btn.disabled = true;
  const { data, error } = await client.rpc("toggle_vault_video_like", {
    p_video_id: state.activeVideoId
  });
  btn.disabled = false;

  if (error || !data?.ok) {
    showToast(data?.error || error?.message || "ERROR AL REGISTRAR LIKE");
    return;
  }

  if (data.liked) state.likedVideoIds.add(state.activeVideoId);
  else state.likedVideoIds.delete(state.activeVideoId);

  const vid = state.videos.find(v => String(v.id) === state.activeVideoId);
  if (vid) vid.likes_count = Number(data.likes_count) || 0;
  document.getElementById("likeVideoCount").textContent = String(Number(data.likes_count) || 0);
  renderGallery();
}

async function handleDeleteCurrentVideo() {
  if (!client || !state.activeVideoId) return;
  const btn = document.getElementById("deleteVideoBtn");
  btn.disabled = true;
  const { data, error } = await client.rpc("delete_vault_video", {
    p_video_id: state.activeVideoId
  });
  btn.disabled = false;

  if (error || !data?.ok) {
    showToast(data?.error || error?.message || "NO SE PUDO ELIMINAR");
    return;
  }

  state.videos = state.videos.filter(v => String(v.id) !== state.activeVideoId);
  closeVideoPlayer();
  renderGallery();
  showToast("REPLAY ELIMINADO");
}

/* ==========================================================================
   8. EVENTOS ESTÁTICOS Y ARRANQUE
   ========================================================================== */
function bindStaticEvents() {
  bindSweepLinks(document);

  // Cambio de pestañas
  document.querySelectorAll("[data-vault-tab]").forEach(btn => {
    btn.addEventListener("click", () => {
      switchVaultTab(btn.getAttribute("data-vault-tab"));
    });
  });

  // Idioma ES / EN
  document.getElementById("langToggleBtn")?.addEventListener("click", () => {
    state.lang = state.lang === "es" ? "en" : "es";
    applyTranslations();
    updateSessionUI();
    renderDivisionCounts();
    renderNewsFeed();
    renderTryoutApplications();
    renderGallery();
  });

  // Filtros de novedades
  document.querySelectorAll("[data-news-filter]").forEach(btn => {
    btn.addEventListener("click", () => {
      setNewsFilter(btn.getAttribute("data-news-filter"));
    });
  });

  document.getElementById("refreshNewsBtn")?.addEventListener("click", async () => {
    await loadVaultNews();
    showToast(state.lang === "es" ? "NOVEDADES SINCRONIZADAS" : "UPDATES SYNCED");
  });

  // Modal convocatoria torneo
  document.getElementById("openCallupModalBtn")?.addEventListener("click", openCallupModal);
  document.getElementById("closeCallupModalBtn")?.addEventListener("click", closeCallupModal);
  document.getElementById("cancelCallupBtn")?.addEventListener("click", closeCallupModal);
  document.getElementById("callupModalOverlay")?.addEventListener("click", (e) => {
    if (e.target.id === "callupModalOverlay") closeCallupModal();
  });
  document.getElementById("callupPlayerSearch")?.addEventListener("input", renderCallupPlayersGrid);
  document.getElementById("callupRosterFilter")?.addEventListener("change", renderCallupPlayersGrid);
  document.getElementById("callupForm")?.addEventListener("submit", handleCallupSubmit);

  // Formulario Tryouts + filtros staff
  document.getElementById("tryoutForm")?.addEventListener("submit", handleTryoutSubmit);
  document.querySelectorAll("[data-tryout-filter]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.tryoutStatusFilter = btn.getAttribute("data-tryout-filter");
      document.querySelectorAll("[data-tryout-filter]").forEach(b => {
        b.classList.toggle("active", b.getAttribute("data-tryout-filter") === state.tryoutStatusFilter);
      });
      renderTryoutApplications();
    });
  });

  // Galería + modales video
  document.querySelectorAll("[data-gallery-filter]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.galleryFilter = btn.getAttribute("data-gallery-filter");
      document.querySelectorAll("[data-gallery-filter]").forEach(b => {
        b.classList.toggle("active", b.getAttribute("data-gallery-filter") === state.galleryFilter);
      });
      renderGallery();
    });
  });

  document.getElementById("openUploadVideoBtn")?.addEventListener("click", openUploadVideoModal);
  document.getElementById("closeUploadVideoBtn")?.addEventListener("click", closeUploadVideoModal);
  document.getElementById("cancelUploadVideoBtn")?.addEventListener("click", closeUploadVideoModal);
  document.getElementById("uploadVideoModalOverlay")?.addEventListener("click", (e) => {
    if (e.target.id === "uploadVideoModalOverlay") closeUploadVideoModal();
  });
  document.getElementById("uploadVideoForm")?.addEventListener("submit", handleVideoUpload);

  document.getElementById("closeVideoPlayerBtn")?.addEventListener("click", closeVideoPlayer);
  document.getElementById("videoPlayerModalOverlay")?.addEventListener("click", (e) => {
    if (e.target.id === "videoPlayerModalOverlay") closeVideoPlayer();
  });
  document.getElementById("likeVideoBtn")?.addEventListener("click", handleToggleVideoLike);
  document.getElementById("deleteVideoBtn")?.addEventListener("click", handleDeleteCurrentVideo);

  // Escape para cerrar modales
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeCallupModal();
      closeUploadVideoModal();
      closeVideoPlayer();
    }
  });
}

function getInitialTabFromUrl() {
  const hash = String(window.location.hash || "").replace(/^#/, "").toLowerCase();
  const qTab = new URLSearchParams(window.location.search).get("tab")?.toLowerCase() || "";
  const candidate = qTab || hash;
  if (["news", "tryouts", "gallery"].includes(candidate)) return candidate;
  return "news";
}

window.addEventListener("DOMContentLoaded", async () => {
  client = initSupabase();
  applyTranslations();
  bindStaticEvents();
  switchVaultTab(getInitialTabFromUrl(), false);

  await loadAuthAndPlayers();
  await Promise.all([
    loadVaultNews(),
    loadTryoutApplications(),
    loadVaultVideos()
  ]);

  subscribeRealtimeNews();
});
