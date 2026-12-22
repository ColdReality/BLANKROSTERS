/* ==========================================================================
   0. CONFIGURATION BLOCK (EXACT PRESERVED CREDENTIALS)
   ========================================================================== */
const MEMBRANA_CONFIG = {
  SUPABASE_URL: "https://wjelgbvmutdkyfagbgdl.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndqZWxnYnZtdXRka3lmYWdiZ2RsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1NDMwODQsImV4cCI6MjExMzExOTA4NH0.oH06sWyVvXkc1VQok43FqyaKHToMTic9uKifwmb2NKg",
  WORKER_URL: "https://membrana-engine.asteryc6.workers.dev"
};

const STAFF_ACCESS_CODE = "1073669395";

/* ==========================================================================
   1. CONSTANTS, STAFF ROLE HIERARCHY & DEMO FALLBACK DATA
   ========================================================================== */
const DIVISIONS = ["ALL", "BLANK", "Divine Sorrow", "Kore", "Eclipsed", "Last Knights", "Lilium Protocol"];

const DEFAULT_STAFF_ROLES = [
  { role_name: "CEO",                  color_hex: "#B45309", sort_order: 1 },
  { role_name: "COO",                  color_hex: "#B91C1C", sort_order: 2 },
  { role_name: "Project Manager",      color_hex: "#7E22CE", sort_order: 3 },
  { role_name: "Coach",                color_hex: "#0369A1", sort_order: 4 },
  { role_name: "Asistente",            color_hex: "#0F766E", sort_order: 5 },
  { role_name: "Moderador",            color_hex: "#15803D", sort_order: 6 },
  { role_name: "Artista",              color_hex: "#BE185D", sort_order: 7 },
  { role_name: "Creador de Contenido", color_hex: "#C2410C", sort_order: 8 }
];

const RANK_TIERS = [
  { rank: "E", min: 0, max: 500, range: "0 – 499 XP" },
  { rank: "D", min: 500, max: 1500, range: "500 – 1,499 XP" },
  { rank: "C", min: 1500, max: 3000, range: "1,500 – 2,999 XP" },
  { rank: "B", min: 3000, max: 5500, range: "3,000 – 5,499 XP (Min. Diamante IV)" },
  { rank: "A", min: 5500, max: 9000, range: "5,500 – 8,999 XP (Min. Master)" },
  { rank: "S", min: 9000, max: 9000, range: "9,000+ XP (Min. GM / Challenger)" }
];

const TIER_ORDER = {
  IRON: 1, HIERRO: 1,
  BRONZE: 2, BRONCE: 2,
  SILVER: 3, PLATA: 3,
  GOLD: 4, ORO: 4,
  PLATINUM: 5, PLATINO: 5,
  EMERALD: 6, ESMERALDA: 6,
  DIAMOND: 7, DIAMANTE: 7,
  MASTER: 8,
  GRANDMASTER: 9,
  CHALLENGER: 10
};

const DIV_ORDER = { IV: 0, III: 1, II: 2, I: 3 };

function getEloScore(rankStr) {
  if (!rankStr) return -1;
  const normalized = String(rankStr)
    .toUpperCase()
    .replace("GRAND MASTER", "GRANDMASTER");

  const match = normalized.match(
    /\b(IRON|HIERRO|BRONZE|BRONCE|SILVER|PLATA|GOLD|ORO|PLATINUM|PLATINO|EMERALD|ESMERALDA|DIAMOND|DIAMANTE|MASTER|GRANDMASTER|CHALLENGER)\b(?:\s+(IV|III|II|I)\b)?(?:.*?\((-?\d+)\s*LP\))?/
  );
  if (!match) return -1;

  const tier = TIER_ORDER[match[1]] || 0;
  const isApex = tier >= TIER_ORDER.MASTER;
  const div = isApex ? 0 : (DIV_ORDER[match[2]] ?? 0);
  const lp = match[3] ? Number(match[3]) : 0;

  return tier * 100000 + div * 10000 + lp;
}

const ROLE_RULES = [
  { role: "TOP", cs: "≥ 7.5 CS/min", vision: "≥ 0.8 vis/min", deaths: "≤ 4", pool: "100% Pool" },
  { role: "JUNGLE", cs: "≥ 6.2 CS/min", vision: "≥ 1.0 vis/min", deaths: "≤ 4", pool: "100% Pool" },
  { role: "MID", cs: "≥ 7.8 CS/min", vision: "≥ 0.9 vis/min", deaths: "≤ 4", pool: "100% Pool" },
  { role: "ADC", cs: "≥ 8.2 CS/min", vision: "≥ 0.8 vis/min", deaths: "≤ 3", pool: "100% Pool" },
  { role: "SUPPORT", cs: "— (Omitido)", vision: "≥ 1.8 vis/min", deaths: "≤ 4", pool: "100% Pool" }
];

const DEMO_PLAYERS = [
  {
    id: "demo-flugel",
    user_id: null,
    discord_id: null,
    discord_username: null,
    avatar_url: null,
    riot_name: "ƒlugel",
    riot_tag: "BLANK",
    division: "BLANK",
    role: "MID",
    champion_pool: ["Diana", "Vex", "Aurora", "Neeko"],
    xp: 0,
    membrana_rank: "E",
    lol_rank: "PLATINUM III",
    active: true
  }
];

const DEMO_QUESTS = [
  {
    id: "demo-q1",
    player_id: "demo-flugel",
    title: "PRECISIÓN DE FARMEO: Alcanza 7.8+ CS/min en 3 partidas",
    metric: "cs_min",
    target_value: 7.8,
    required_matches: 3,
    current_progress: 0,
    xp_reward: 150,
    status: "ACTIVE",
    created_at: new Date().toISOString(),
    completed_at: null
  }
];

/* ==========================================================================
   2. APPLICATION STATE & BILINGUAL DICTIONARY
   ========================================================================== */
let supabaseClient = null;
let authSubscription = null;
let divisionTooltipEl = null;

const state = {
  lang: "es",
  mode: "DEMO",
  currentRoute: "poster",
  session: null,
  players: [],
  quests: [],
  staffRoles: [...DEFAULT_STAFF_ROLES],
  pendingClaims: [],
  hybridBounties: [],
  musicRequests: [],
  hasPendingBounty: false,
  selectedPlayerId: null,
  questDivision: "ALL",
  rosterDivision: "ALL",
  autoOnboarded: false,
  staffUnlocked: false
};

const I18N = {
  es: {
    kpiPlayers: "JUGADORES",
    kpiQuests: "MISIONES",
    kpiXp: "XP TOTAL",
    b1Title: "PERFIL DE JUGADOR",
    b1Desc: "Dossier individual de rendimiento, progresión de rango Membrana, champion pool y misión activa.",
    b2Title: "MISIONES",
    b2Desc: "Completa misiones activas para sumar XP, subir de rango y acceder a recompensas exclusivas de BLANK.",
    b3Title: "ROSTERS & LEADERBOARD",
    vfCta: "[ ABRIR LEADERBOARD → ]",
    b4Title: "VINCULAR CUENTA",
    b4Desc: "Inicia sesión con Discord, ingresa tu código de invitación de BLANK y registra tu Riot ID para empezar a sumar XP.",
    specTitle: "SISTEMA MEMBRANA",
    specCopy: "Seguimiento y mejora continua para jugadores de BLANK. Todos inician en <strong>Rango E</strong> (el más bajo) y ascienden completando misiones para ganar XP hasta alcanzar <strong>Rango S</strong> (el nivel élite).",
    manifestoCopy: "Membrana impulsa la evolución competitiva de los jugadores de BLANK mediante misiones estructuradas, seguimiento de desempeño y una escala de progresión de Rango E hasta Rango S que desbloquea recompensas y oportunidades de ascenso dentro de la organización.",
    discordLoginBtn: "[ ACCESO DISCORD ]",
    myAccountBtn: "[ MI CUENTA ]",
    backPoster: "[ ← POSTER (ESC) ]"
  },
  en: {
    kpiPlayers: "PLAYERS",
    kpiQuests: "QUESTS",
    kpiXp: "TOTAL XP",
    b1Title: "PLAYER PROFILE",
    b1Desc: "Individual performance dossier, Membrana rank progression, champion pool, and active quest.",
    b2Title: "QUESTS",
    b2Desc: "Complete active quests to earn XP, climb Membrana ranks, and unlock exclusive BLANK rewards.",
    b3Title: "ROSTERS & LEADERBOARD",
    vfCta: "[ OPEN LEADERBOARD → ]",
    b4Title: "LINK ACCOUNT",
    b4Desc: "Sign in with Discord, enter your BLANK invite code, and register your Riot ID to start earning XP.",
    specTitle: "MEMBRANA SYSTEM",
    specCopy: "Continuous tracking and improvement for BLANK players. Everyone starts at <strong>Rank E</strong> (the lowest tier) and climbs by completing quests for XP all the way to <strong>Rank S</strong> (elite tier).",
    manifestoCopy: "Membrana drives the competitive growth of BLANK players through structured missions, performance tracking, and a Rank E to Rank S progression ladder that unlocks rewards and roster promotion opportunities.",
    discordLoginBtn: "[ DISCORD ACCESS ]",
    myAccountBtn: "[ MY ACCOUNT ]",
    backPoster: "[ ← POSTER (ESC) ]"
  }
};

/* ==========================================================================
   3. HELPERS (XSS ESCAPE, STAFF FILTERS, WEEK KEY, CREDENTIALS)
   ========================================================================== */
function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isStaffDivision(player) {
  return String(player?.division || "").trim().toUpperCase() === "STAFF";
}

function getCompetitivePlayers() {
  return state.players.filter(p => !isStaffDivision(p));
}

function getStaffPlayers() {
  return state.players.filter(p => isStaffDivision(p));
}

function getCurrentUtcWeekKey() {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function getRankProgress(xp) {
  const val = Number(xp) || 0;
  const idx = RANK_TIERS.findIndex((t, i) => i === RANK_TIERS.length - 1 || val < t.max);
  const tier = RANK_TIERS[idx >= 0 ? idx : 0];
  if (tier.rank === "S") {
    return { rank: "S", pct: 100, label: `${val} XP // MAX RANK` };
  }
  const next = RANK_TIERS[idx + 1];
  const pct = Math.min(100, Math.max(0, Math.round(((val - tier.min) / (tier.max - tier.min)) * 100)));
  return { rank: tier.rank, pct, label: `${val} / ${tier.max} XP → RANK ${next.rank}` };
}

function getEffectiveConfig() {
  const lsUrl = (localStorage.getItem("membrana_sb_url") || "").trim();
  const lsKey = (localStorage.getItem("membrana_sb_key") || "").trim();
  const lsWorker = (localStorage.getItem("membrana_worker_url") || "").trim();

  const url = (lsUrl || MEMBRANA_CONFIG.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const anonKey = (lsKey || MEMBRANA_CONFIG.SUPABASE_ANON_KEY || "").trim();
  const workerUrl = (lsWorker || MEMBRANA_CONFIG.WORKER_URL || "").trim().replace(/\/+$/, "");

  const configured =
    url.startsWith("https://") &&
    anonKey.length > 20 &&
    !anonKey.includes("PEGA_AQUI");

  return { url, anonKey, workerUrl, configured };
}

function getLinkedPlayer() {
  if (!state.session?.user) return null;
  return state.players.find(p => p.user_id === state.session.user.id) || null;
}

function mergeStaffRoles(dbRoles) {
  const map = new Map();
  DEFAULT_STAFF_ROLES.forEach(r => map.set(r.role_name, { ...r }));
  (dbRoles || []).forEach(r => {
    if (!r?.role_name) return;
    const existing = map.get(r.role_name);
    map.set(r.role_name, {
      role_name: r.role_name,
      color_hex: r.color_hex || existing?.color_hex || "#0A0A0A",
      sort_order: typeof r.sort_order === "number" ? r.sort_order : (existing?.sort_order ?? 99)
    });
  });
  return Array.from(map.values()).sort((a, b) => a.sort_order - b.sort_order);
}

/* ==========================================================================
   4. PROCEDURAL HALFTONE BOTANICAL ORCHID CANVAS
   ========================================================================== */
function drawHalftoneOrchid() {
  const canvas = document.getElementById("orchidCanvas");
  if (!canvas) return;
  const rect = canvas.parentElement.getBoundingClientRect();
  const w = Math.max(320, Math.floor(rect.width));
  const h = Math.max(480, Math.floor(rect.height));

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = w * dpr;
  canvas.height = h * dpr;

  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const octx = off.getContext("2d");

  const cx = w * 0.5;
  const cy = h * 0.52;
  const scale = Math.min(w * 0.42, h * 0.46);

  octx.save();
  octx.strokeStyle = "rgba(0,0,0,0.85)";
  octx.lineWidth = Math.max(4, scale * 0.022);
  octx.lineCap = "round";
  octx.beginPath();
  octx.moveTo(cx - scale * 0.08, h * 0.98);
  octx.bezierCurveTo(
    cx - scale * 0.03, cy + scale * 0.35,
    cx + scale * 0.06, cy - scale * 0.15,
    cx - scale * 0.02, cy - scale * 0.85
  );
  octx.stroke();

  octx.lineWidth = Math.max(3, scale * 0.015);
  octx.beginPath();
  octx.moveTo(cx - scale * 0.01, cy + scale * 0.1);
  octx.quadraticCurveTo(cx - scale * 0.28, cy - scale * 0.05, cx - scale * 0.42, cy - scale * 0.25);
  octx.stroke();

  function drawLeaf(x, y, rx, ry, rot, alpha) {
    octx.save();
    octx.translate(x, y);
    octx.rotate(rot);
    const g = octx.createRadialGradient(0, 0, rx * 0.1, 0, 0, ry);
    g.addColorStop(0, `rgba(0,0,0,${alpha})`);
    g.addColorStop(0.75, `rgba(0,0,0,${alpha * 0.55})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    octx.fillStyle = g;
    octx.beginPath();
    octx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    octx.fill();
    octx.restore();
  }

  drawLeaf(cx - scale * 0.18, cy + scale * 0.58, scale * 0.11, scale * 0.42, -0.58, 0.85);
  drawLeaf(cx + scale * 0.14, cy + scale * 0.62, scale * 0.10, scale * 0.38, 0.52, 0.78);
  drawLeaf(cx - scale * 0.06, cy + scale * 0.72, scale * 0.09, scale * 0.34, -0.18, 0.72);

  function drawOrchidBloom(bx, by, r, rot) {
    octx.save();
    octx.translate(bx, by);
    octx.rotate(rot);
    const petals = [
      { a: -Math.PI / 2,   rx: r * 0.38, ry: r * 0.72, d: r * 0.45, op: 0.72 },
      { a: -0.25,          rx: r * 0.52, ry: r * 0.78, d: r * 0.42, op: 0.82 },
      { a: Math.PI + 0.25, rx: r * 0.52, ry: r * 0.78, d: r * 0.42, op: 0.82 },
      { a: 0.78,           rx: r * 0.34, ry: r * 0.64, d: r * 0.44, op: 0.68 },
      { a: Math.PI - 0.78, rx: r * 0.34, ry: r * 0.64, d: r * 0.44, op: 0.68 }
    ];
    petals.forEach(p => {
      octx.save();
      octx.rotate(p.a);
      const g = octx.createRadialGradient(0, p.d * 0.7, r * 0.05, 0, p.d, p.ry);
      g.addColorStop(0, `rgba(0,0,0,${p.op})`);
      g.addColorStop(0.65, `rgba(0,0,0,${p.op * 0.55})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      octx.fillStyle = g;
      octx.beginPath();
      octx.ellipse(0, p.d, p.rx, p.ry * 0.72, 0, 0, Math.PI * 2);
      octx.fill();
      octx.restore();
    });
    const cg = octx.createRadialGradient(0, 0, 1, 0, 0, r * 0.36);
    cg.addColorStop(0, "rgba(0,0,0,0.95)");
    cg.addColorStop(1, "rgba(0,0,0,0)");
    octx.fillStyle = cg;
    octx.beginPath();
    octx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
    octx.fill();
    octx.restore();
  }

  drawOrchidBloom(cx + scale * 0.04, cy - scale * 0.66, scale * 0.34, 0.12);
  drawOrchidBloom(cx - scale * 0.14, cy - scale * 0.28, scale * 0.32, -0.22);
  drawOrchidBloom(cx + scale * 0.16, cy + scale * 0.02, scale * 0.31, 0.28);
  drawOrchidBloom(cx + scale * 0.06, cy + scale * 0.36, scale * 0.26, -0.1);
  drawOrchidBloom(cx - scale * 0.38, cy - scale * 0.22, scale * 0.13, -0.4);
  drawOrchidBloom(cx - scale * 0.28, cy - scale * 0.12, scale * 0.11, -0.2);
  octx.restore();

  const imgData = octx.getImageData(0, 0, w, h).data;
  const step = w < 640 ? 6 : 7;
  ctx.fillStyle = "#0A0A0A";

  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const alpha = imgData[(y * w + x) * 4 + 3] / 255;
      if (alpha > 0.08) {
        const radius = Math.min(step * 0.46, alpha * step * 0.48);
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

/* ==========================================================================
   5. SUPABASE INITIALIZATION, AUTH & DATA LOADING
   ========================================================================== */
function initSupabaseClient() {
  if (authSubscription) {
    authSubscription.unsubscribe();
    authSubscription = null;
  }

  const cfg = getEffectiveConfig();
  if (!cfg.configured || !window.supabase?.createClient) {
    supabaseClient = null;
    state.mode = "DEMO";
    state.session = null;
    return false;
  }

  supabaseClient = window.supabase.createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });

  const { data } = supabaseClient.auth.onAuthStateChange(async (event, session) => {
    state.session = session || null;
    updateTopBar();
    if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "SIGNED_OUT") {
      await loadData();
      if (state.currentRoute === "staff") {
        await loadStaffConsoleData();
      }
      checkAutoOnboarding();
      renderCurrentView();
    }
  });
  authSubscription = data?.subscription || null;
  return true;
}

async function loadData() {
  if (!supabaseClient) {
    state.mode = "DEMO";
    state.players = DEMO_PLAYERS;
    state.quests = DEMO_QUESTS;
    state.staffRoles = [...DEFAULT_STAFF_ROLES];
    state.hasPendingBounty = false;
    if (!state.selectedPlayerId) state.selectedPlayerId = state.players[0]?.id || null;
    updateTopBar();
    updatePosterCards();
    return;
  }

  try {
    const { data: sessionData } = await supabaseClient.auth.getSession();
    state.session = sessionData?.session || null;

    const [playersRes, questsRes, rolesRes] = await Promise.all([
      supabaseClient.from("players").select("*").eq("active", true).order("xp", { ascending: false }),
      supabaseClient.from("quests").select("*").order("created_at", { ascending: false }),
      supabaseClient.from("staff_roles").select("*").order("sort_order", { ascending: true })
    ]);

    if (playersRes.error) throw playersRes.error;
    if (questsRes.error) throw questsRes.error;

    state.mode = "LIVE";
    state.players = Array.isArray(playersRes.data) ? playersRes.data : [];
    state.quests = Array.isArray(questsRes.data) ? questsRes.data : [];
    state.staffRoles = mergeStaffRoles(rolesRes?.error ? [] : rolesRes?.data);

    const linked = getLinkedPlayer();
    if (linked && !state.selectedPlayerId) {
      state.selectedPlayerId = linked.id;
    } else if (!state.players.some(p => p.id === state.selectedPlayerId)) {
      state.selectedPlayerId = linked?.id || state.players[0]?.id || null;
    }

    // Punto de aviso discreto si el jugador competitivo tiene contrato nuevo o caja lista
    state.hasPendingBounty = false;
    if (linked && !isStaffDivision(linked)) {
      const { data: bRows, error: bErr } = await supabaseClient
        .from("player_bounties")
        .select("status")
        .eq("player_id", linked.id)
        .eq("week_key", getCurrentUtcWeekKey())
        .limit(1);

      if (!bErr) {
        const b = bRows?.[0] || null;
        state.hasPendingBounty = !b || b.status === "COMPLETED";
      }
    }
  } catch (err) {
    console.error("Membrana load error:", err);
    state.mode = "DEMO";
    state.players = DEMO_PLAYERS;
    state.quests = DEMO_QUESTS;
    state.staffRoles = [...DEFAULT_STAFF_ROLES];
    state.hasPendingBounty = false;
    if (!state.selectedPlayerId) state.selectedPlayerId = state.players[0]?.id || null;
  }

  updateTopBar();
  updatePosterCards();
}

async function loadStaffConsoleData() {
  if (!supabaseClient || state.mode !== "LIVE") {
    state.pendingClaims = [];
    state.hybridBounties = [];
    state.musicRequests = [];
    return;
  }
  try {
    const [claimsRes, bountiesRes, musicRes] = await Promise.all([
      supabaseClient
        .from("reward_claims")
        .select("*, players(riot_name, riot_tag, discord_username)")
        .eq("status", "PENDING")
        .order("created_at", { ascending: true }),
      supabaseClient
        .from("player_bounties")
        .select("*, players(riot_name, riot_tag, division), bounty_templates(title, validation_mode)")
        .eq("status", "ACTIVE")
        .order("assigned_at", { ascending: true }),
      supabaseClient
        .from("music_requests")
        .select("*, players(riot_name, riot_tag, discord_username)")
        .eq("status", "PROCESSING")
        .order("created_at", { ascending: true })
    ]);

    state.pendingClaims = !claimsRes.error && Array.isArray(claimsRes.data) ? claimsRes.data : [];
    const activeBounties = !bountiesRes.error && Array.isArray(bountiesRes.data) ? bountiesRes.data : [];
    state.hybridBounties = activeBounties.filter(
      b => b.bounty_templates?.validation_mode === "STAFF_HYBRID"
    );
    state.musicRequests = !musicRes.error && Array.isArray(musicRes.data) ? musicRes.data : [];
  } catch (err) {
    console.error("Staff console load error:", err);
  }
}

function checkAutoOnboarding() {
  if (state.autoOnboarded) return;
  if (state.mode === "LIVE" && state.session?.user && !getLinkedPlayer()) {
    state.autoOnboarded = true;
    navigate("discord");
  }
}

/* ==========================================================================
   6. TOP BAR & POSTER TELEMETRY UPDATES
   ========================================================================== */
function updateTopBar() {
  const dict = I18N[state.lang];
  const authBtn = document.getElementById("authTopBtn");
  if (state.session?.user) {
    const meta = state.session.user.user_metadata || {};
    const name = meta.full_name || meta.name || meta.custom_claims?.global_name || "DISCORD";
    const avatar = meta.avatar_url || "";
    authBtn.className = "btn-brutal outline";
    authBtn.innerHTML = `
      ${avatar ? `<img src="${esc(avatar)}" alt="" class="avatar-xs" onerror="this.style.display='none'" />` : ""}
      <span>${esc(name)}</span>
      <span>${dict.myAccountBtn}</span>
    `;
  } else {
    authBtn.className = "btn-brutal";
    authBtn.textContent = dict.discordLoginBtn;
  }

  document.getElementById("backPosterBtn").textContent = dict.backPoster;
}

function updatePosterCards() {
  const es = state.lang === "es";
  const competitive = getCompetitivePlayers();
  const compIds = new Set(competitive.map(p => p.id));
  const activeQuests = state.quests.filter(q => q.status === "ACTIVE" && compIds.has(q.player_id));
  const totalXp = competitive.reduce((sum, p) => sum + (Number(p.xp) || 0), 0);

  document.getElementById("kpiPlayersVal").textContent = String(competitive.length);
  document.getElementById("kpiQuestsVal").textContent = String(activeQuests.length);
  document.getElementById("kpiXpVal").textContent = totalXp.toLocaleString();

  const linked = getLinkedPlayer();
  const featured = linked || competitive[0] || state.players[0];
  const b1Chip = document.getElementById("b1Chip");
  if (featured) {
    const label = isStaffDivision(featured)
      ? (featured.staff_role || "STAFF").toUpperCase()
      : `RANK ${featured.membrana_rank || "E"}`;
    const dotTitle = es ? "Contrato o caja pendiente en Perfil" : "Pending contract or box in Profile";
    b1Chip.innerHTML = `${state.hasPendingBounty ? `<span class="poster-alert-dot" title="${dotTitle}"></span>` : ""}<span>${esc(label)}</span>`;
    document.getElementById("b1Meta").textContent = `${featured.riot_name}#${featured.riot_tag}`;
  } else {
    b1Chip.textContent = "RANK E";
    document.getElementById("b1Meta").textContent = "—";
  }

  document.getElementById("b2Chip").textContent = `${activeQuests.length} ${es ? "ACTIVAS" : "ACTIVE"}`;
  document.getElementById("b3Chip").textContent = `${competitive.length} ${es ? "JUGADORES" : "PLAYERS"}`;

  if (state.session?.user) {
    document.getElementById("b4Chip").textContent = linked ? (es ? "VINCULADO" : "LINKED") : (es ? "PENDIENTE" : "PENDING");
    document.getElementById("b4Meta").textContent = linked
      ? `${linked.riot_name}#${linked.riot_tag}`
      : (es ? "COMPLETAR REGISTRO" : "COMPLETE LINK");
  } else {
    document.getElementById("b4Chip").textContent = "DISCORD";
    document.getElementById("b4Meta").textContent = "BLANK ACCESS";
  }

  const dict = I18N[state.lang];
  document.querySelectorAll("[data-i18n]").forEach(el => {
    const key = el.getAttribute("data-i18n");
    if (!dict[key]) return;
    if (key === "specCopy") {
      el.innerHTML = dict[key];
    } else {
      el.textContent = dict[key];
    }
  });
}

/* ==========================================================================
   7. FLOATING DIVISION PROMOTION TOOLTIP (APPENDED TO BODY)
   ========================================================================== */
function ensureDivisionTooltip() {
  if (!divisionTooltipEl) {
    divisionTooltipEl = document.createElement("div");
    divisionTooltipEl.className = "division-tooltip";
    divisionTooltipEl.setAttribute("role", "tooltip");
    document.body.appendChild(divisionTooltipEl);
  }
  const es = state.lang === "es";
  divisionTooltipEl.innerHTML = `
    <div class="dt-title">${es ? "MISIÓN DE TITULARIDAD // PROMOCIÓN" : "STARTER MISSION // PROMOTION"}</div>
    <div class="dt-desc">
      ${es
        ? 'Después de completar la <strong>"Misión de Titularidad"</strong> se otorgará la oportunidad de promover a una escuadra superior.'
        : 'After completing the <strong>"Misión de Titularidad"</strong> you will be granted the opportunity to promote to a higher squad.'}
    </div>
    <div class="dt-cond-title">${es ? "CONDICIONES:" : "CONDITIONS:"}</div>
    <ul class="dt-list">
      <li>${es ? "1- Participación positiva en torneos." : "1- Positive participation in tournaments."}</li>
      <li>${es ? "2- Crecimiento en Elo (LoL)." : "2- Elo growth (LoL)."}</li>
      <li>${es ? "3- Buen comportamiento." : "3- Good behavior."}</li>
    </ul>
  `;
}

function positionDivisionTooltip(clientX, clientY) {
  if (!divisionTooltipEl) return;
  const pad = 14;
  const tw = divisionTooltipEl.offsetWidth || 320;
  const th = divisionTooltipEl.offsetHeight || 160;
  let left = clientX + 16;
  let top = clientY + 16;
  if (left + tw > window.innerWidth - pad) left = clientX - tw - 16;
  if (top + th > window.innerHeight - pad) top = clientY - th - 16;
  divisionTooltipEl.style.left = `${Math.max(pad, left)}px`;
  divisionTooltipEl.style.top = `${Math.max(pad, top)}px`;
}

function showDivisionTooltip(e) {
  ensureDivisionTooltip();
  divisionTooltipEl.classList.add("show");
  positionDivisionTooltip(e.clientX, e.clientY);
}

function hideDivisionTooltip() {
  if (divisionTooltipEl) divisionTooltipEl.classList.remove("show");
}

/* ==========================================================================
   8. HIDDEN STAFF CONSOLE GATE LOGIC
   ========================================================================== */
function renderSecretPanel() {
  const panel = document.getElementById("secretPanel");
  if (!panel) return;

  if (state.staffUnlocked) {
    panel.innerHTML = `
      <button type="button" class="btn-brutal" id="openStaffBtn">[ STAFF CONSOLE ]</button>
      <button type="button" class="secret-mini-btn close" id="closeSecretBtn" aria-label="Cerrar">×</button>
    `;
    document.getElementById("openStaffBtn").addEventListener("click", () => {
      document.getElementById("secretGate").classList.remove("expanded");
      navigate("staff");
    });
    document.getElementById("closeSecretBtn").addEventListener("click", () => {
      document.getElementById("secretGate").classList.remove("expanded");
    });
  } else {
    panel.innerHTML = `
      <input type="password" class="secret-input" id="secretCodeInput" placeholder="Solicitar Acceso a Flugel." aria-label="Solicitar Acceso a Flugel." />
      <button type="button" class="secret-mini-btn" id="submitSecretBtn" aria-label="Validar">→</button>
      <button type="button" class="secret-mini-btn close" id="closeSecretBtn" aria-label="Cerrar">×</button>
    `;
    const input = document.getElementById("secretCodeInput");
    const submit = () => {
      const val = input.value.trim();
      if (val === STAFF_ACCESS_CODE) {
        state.staffUnlocked = true;
        renderSecretPanel();
      } else {
        input.value = "";
        document.getElementById("deniedOverlay").classList.add("show");
      }
    };
    document.getElementById("submitSecretBtn").addEventListener("click", submit);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
      }
    });
    document.getElementById("closeSecretBtn").addEventListener("click", () => {
      document.getElementById("secretGate").classList.remove("expanded");
    });
    setTimeout(() => input.focus(), 40);
  }
}

/* ==========================================================================
   9. MODULE RENDERERS (01 - 05)
   ========================================================================== */

// MODULE 01 — ROUTES DIRECTLY TO ./perfil/
function renderModuleProfile() {
  return "";
}

// MODULE 02 — WARNING (ACTIVE QUESTS BOARD + REWARDS SHOWCASE, EXCLUDING STAFF)
function renderModuleQuests() {
  const es = state.lang === "es";
  const competitive = getCompetitivePlayers();
  const playerMap = Object.fromEntries(competitive.map(p => [p.id, p]));
  const activeList = state.quests.filter(q => {
    if (q.status !== "ACTIVE") return false;
    const pl = playerMap[q.player_id];
    if (!pl) return false;
    if (state.questDivision === "ALL") return true;
    return pl.division === state.questDivision;
  });

  return `
    <div class="dossier-head">
      <div>
        <div class="kicker">WARNING // ${es ? "DIRECTIVAS ACTIVAS" : "ACTIVE DIRECTIVES"}</div>
        <h2 class="giant-id">${es ? "TABLERO DE MISIONES" : "ACTIVE QUESTS BOARD"}</h2>
        <div class="meta-line">${es ? "Completa misiones para ganar XP y subir de rango (E → S). Haz clic en una tarjeta para abrir el perfil." : "Complete quests to earn XP and climb ranks (E → S). Click any card to open the player's profile."}</div>
      </div>
      <div class="filter-row">
        ${DIVISIONS.map(d => `
          <button type="button" class="filter-btn ${state.questDivision === d ? "active" : ""}" data-qdiv="${esc(d)}">${esc(d)}</button>
        `).join("")}
      </div>
    </div>

    <div class="lab-card paper">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
        <div>
          <div class="kicker">${es ? "SISTEMA DE RECOMPENSAS MEMBRANA" : "MEMBRANA REWARDS SYSTEM"}</div>
          <strong style="font-family:var(--font-display); font-size:18px; text-transform:uppercase;">
            ${es ? "RECOMPENSAS MEMBRANA (RANGO E → S)" : "MEMBRANA REWARDS (RANK E → S)"}
          </strong>
        </div>
        <span class="xp-pill-on-light">${es ? "A MAYOR RANGO, MEJORES RECOMPENSAS" : "HIGHER RANK, BETTER REWARDS"}</span>
      </div>
      <p style="font-size:11.5px; color:var(--ink-muted); line-height:1.55;">
        ${es
          ? "Entre más alto sea tu rango en Membrana (desde <strong>Rango E</strong> hasta <strong>Rango S</strong>), mejores cajas misteriosas, fragmentos de Skin y recompensas exclusivas podrás desbloquear en tu Perfil:"
          : "The higher your Membrana rank (from <strong>Rank E</strong> up to <strong>Rank S</strong>), the better mystery boxes, skin fragments, and exclusive rewards you can unlock in your Profile:"}
      </p>
      <div class="grid-3">
        <div class="reward-tier-card">
          <div class="reward-tier-head">
            <span class="rank-emblem-sm">D</span>
            <span class="kicker" style="margin:0;">${es ? "RANGO D" : "RANK D"}</span>
          </div>
          <div class="reward-title">${es ? "Orbe" : "Orb"}</div>
          <div class="reward-sub">${es ? "Recompensa de rango D" : "Rank D reward"}</div>
        </div>

        <div class="reward-tier-card">
          <div class="reward-tier-head">
            <span class="rank-emblem-sm">A</span>
            <span class="kicker" style="margin:0;">${es ? "RANGO A" : "RANK A"}</span>
          </div>
          <div class="reward-title">${es ? "Jersey de BLANK" : "BLANK Jersey"}</div>
          <div class="reward-sub">${es ? "Recompensa de rango A" : "Rank A reward"}</div>
        </div>

        <div class="reward-tier-card featured">
          <div class="reward-tier-head">
            <span class="xp-pill-on-dark">S</span>
            <span class="kicker" style="margin:0; color:#D4D4D4;">${es ? "RANGO S" : "RANK S"}</span>
          </div>
          <div class="reward-title">${es ? "Ascenso a otra escuadra de BLANK" : "Promotion to another BLANK squad"}</div>
          <div class="reward-sub">${es ? "Recompensa de rango S" : "Rank S reward"}</div>
        </div>
      </div>
    </div>

    <div class="grid-2">
      ${activeList.length ? activeList.map(q => {
        const pl = playerMap[q.player_id];
        const pct = Math.min(100, Math.round((q.current_progress / Math.max(1, q.required_matches)) * 100));
        return `
          <div class="quest-card-item" data-open-player="${esc(q.player_id)}">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
              <strong style="font-size:12px;">
                ${pl ? `${esc(pl.riot_name)}#${esc(pl.riot_tag)} · ${esc(pl.division)} · ${esc(pl.role)}` : "PLAYER"}
              </strong>
              <span class="xp-pill-on-light">+${Number(q.xp_reward) || 0} XP</span>
            </div>
            <div style="font-size:12px; font-weight:500;">${esc(q.title)}</div>
            <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
            <div style="display:flex; justify-content:space-between; font-size:10.5px; color:var(--ink-muted);">
              <span>METRIC: ${esc(q.metric).toUpperCase()}</span>
              <span>${q.current_progress} / ${q.required_matches} (${pct}%)</span>
            </div>
          </div>
        `;
      }).join("") : `
        <div class="lab-card" style="grid-column:1 / -1;">
          ${es ? "No hay misiones activas para esta división." : "No active quests for this division."}
        </div>
      `}
    </div>
  `;
}

// HELPER: DISCORD-STYLE STAFF ELO SIDEBAR
function renderStaffSidebarHtml() {
  const es = state.lang === "es";
  const staffMembers = getStaffPlayers();
  const sortedRoles = [...state.staffRoles].sort((a, b) => a.sort_order - b.sort_order);

  const groups = [];
  const assignedIds = new Set();

  sortedRoles.forEach(roleObj => {
    const key = roleObj.role_name.toLowerCase();
    const members = staffMembers
      .filter(m => String(m.staff_role || "").trim().toLowerCase() === key)
      .sort((a, b) => getEloScore(b.lol_rank) - getEloScore(a.lol_rank));

    if (members.length > 0) {
      members.forEach(m => assignedIds.add(m.id));
      groups.push({
        label: roleObj.role_name,
        color: roleObj.color_hex || "#0A0A0A",
        members
      });
    }
  });

  const unassigned = staffMembers
    .filter(m => !assignedIds.has(m.id))
    .sort((a, b) => getEloScore(b.lol_rank) - getEloScore(a.lol_rank));

  if (unassigned.length > 0) {
    groups.push({
      label: "STAFF",
      color: "#525252",
      members: unassigned
    });
  }

  return `
    <aside class="staff-sidebar" aria-label="Staff Elo Ranking">
      <div class="staff-sidebar-head">
        <span>STAFF // ELO</span>
        <span>${staffMembers.length}</span>
      </div>
      <div class="staff-sidebar-body">
        ${groups.length ? groups.map(g => `
          <div class="staff-role-group">
            <div class="staff-role-heading" style="color:${esc(g.color)};">
              <span>${esc(g.label)}</span>
              <span>${g.members.length}</span>
            </div>
            ${g.members.map(m => `
              <div class="staff-member-row" data-open-player="${esc(m.id)}" title="${esc(m.riot_name)}#${esc(m.riot_tag)}">
                ${m.avatar_url
                  ? `<img src="${esc(m.avatar_url)}" alt="" class="avatar-sm" onerror="this.style.display='none'" />`
                  : `<span class="avatar-sm" style="display:grid;place-items:center;font-weight:700;font-size:10px;background:var(--ink);color:#fff;">${esc((m.riot_name || "S").slice(0, 1).toUpperCase())}</span>`}
                <div class="staff-member-info">
                  <span class="staff-member-name" style="color:${esc(g.color)};">${esc(m.riot_name)}#${esc(m.riot_tag)}</span>
                  <span class="staff-member-elo">${esc(m.lol_rank || "UNRANKED")}</span>
                </div>
              </div>
            `).join("")}
          </div>
        `).join("") : `
          <div style="font-size:11px; color:var(--ink-muted); padding:6px 2px;">
            ${es ? "Sin miembros de Staff registrados." : "No Staff members registered."}
          </div>
        `}
      </div>
    </aside>
  `;
}

// MODULE 03 — M-BLNK-26 (COMPETITIVE LEADERBOARD + STAFF ELO SIDEBAR)
function renderModuleRoster() {
  const es = state.lang === "es";
  const competitive = getCompetitivePlayers();
  const list = (state.rosterDivision === "ALL"
    ? [...competitive]
    : competitive.filter(p => p.division === state.rosterDivision)
  ).sort((a, b) => {
    const eloDiff = getEloScore(b.lol_rank) - getEloScore(a.lol_rank);
    if (eloDiff !== 0) return eloDiff;
    return (Number(b.xp) || 0) - (Number(a.xp) || 0);
  });

  return `
    <div class="dossier-head">
      <div>
        <div class="kicker">M-BLNK-26 // ${es ? "MATRIZ DE ORGANIZACIÓN" : "ORGANIZATION MATRIX"}</div>
        <h2 class="giant-id">ROSTERS &amp; LEADERBOARD</h2>
        <div class="meta-line">
          ${es
            ? "Pasa el cursor sobre cualquier división para ver las condiciones de la Misión de Titularidad."
            : "Hover over any division to view Starter Mission promotion conditions."}
        </div>
      </div>
      <div class="filter-row">
        ${DIVISIONS.map(d => `
          <button
            type="button"
            class="filter-btn ${state.rosterDivision === d ? "active" : ""}"
            data-rdiv="${esc(d)}"
            ${d !== "ALL" ? 'data-div-tooltip="true"' : ""}
          >${esc(d)}</button>
        `).join("")}
      </div>
    </div>

    <div class="roster-split">
      <div class="table-wrap">
        <table class="lab-table">
          <thead>
            <tr>
              <th>#</th>
              <th>${es ? "JUGADOR" : "PLAYER"}</th>
              <th>${es ? "DIVISIÓN [?]" : "DIVISION [?]"}</th>
              <th>${es ? "ROL" : "ROLE"}</th>
              <th>LOL RANK</th>
              <th>MEMBRANA</th>
              <th>XP</th>
              <th>${es ? "MISIÓN ACTIVA" : "ACTIVE QUEST"}</th>
            </tr>
          </thead>
          <tbody>
            ${list.length ? list.map((p, idx) => {
              const aq = state.quests.find(q => q.player_id === p.id && q.status === "ACTIVE");
              return `
                <tr class="clickable" data-open-player="${esc(p.id)}">
                  <td><strong>${idx + 1}</strong></td>
                  <td>
                    <div style="display:flex; align-items:center; gap:8px;">
                      ${p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" class="avatar-sm" onerror="this.style.display='none'" />` : ""}
                      <div>
                        <strong>${esc(p.riot_name)}#${esc(p.riot_tag)}</strong>
                        ${p.discord_username ? `<div style="font-size:10px; color:var(--ink-muted);">@${esc(p.discord_username)}</div>` : ""}
                      </div>
                    </div>
                  </td>
                  <td>
                    <span class="div-hover-target" data-div-tooltip="true">
                      <span>${esc(p.division)}</span>
                      <span class="div-q-tag">[?]</span>
                    </span>
                  </td>
                  <td>${esc(p.role)}</td>
                  <td>${esc(p.lol_rank || "UNRANKED")}</td>
                  <td><span class="rank-emblem-sm">${esc(p.membrana_rank || "E")}</span></td>
                  <td><strong>${Number(p.xp) || 0}</strong></td>
                  <td>${aq ? `${aq.current_progress}/${aq.required_matches} (${esc(aq.metric)})` : "—"}</td>
                </tr>
              `;
            }).join("") : `
              <tr>
                <td colspan="8" style="text-align:center; color:var(--ink-muted); padding:18px;">
                  ${es ? "Sin jugadores en esta división." : "No players in this division."}
                </td>
              </tr>
            `}
          </tbody>
        </table>
      </div>

      ${renderStaffSidebarHtml()}
    </div>
  `;
}

// MODULE 04 — DISCORD ACCESS & RIOT ID LINKING
function renderModuleDiscord() {
  const es = state.lang === "es";

  if (!state.session?.user) {
    return `
      <div class="dossier-head">
        <div>
          <div class="kicker">BLANK // DISCORD</div>
          <h2 class="giant-id">${es ? "ACCESO PARA MIEMBROS BLANK" : "BLANK MEMBER ACCESS"}</h2>
          <div class="meta-line">${es ? "Inicia sesión con tu cuenta de Discord para vincular tu perfil." : "Sign in with your Discord account to link your profile."}</div>
        </div>
      </div>

      <div class="lab-card paper">
        <div class="kicker">${es ? "POR QUÉ USAR DISCORD" : "WHY SIGN IN WITH DISCORD"}</div>
        <p style="font-size:12px; line-height:1.6;">
          ${es
            ? "Al iniciar sesión con Discord vinculas tu identidad de miembro BLANK con Membrana: recibirás menciones en el canal de avisos al completar misiones o subir de rango, y podrás administrar tu Riot ID, rol principal y champion pool directamente."
            : "Signing in with Discord links your BLANK identity to Membrana: you will be mentioned in notifications when completing quests or ranking up, and you can manage your Riot ID, main role, and champion pool directly."}
        </p>
        <div style="margin-top:6px;">
          <button type="button" class="btn-brutal" id="discordOAuthBtn" ${state.mode === "DEMO" ? "disabled" : ""}>
            ${es ? "[ INICIAR SESIÓN CON DISCORD ]" : "[ SIGN IN WITH DISCORD ]"}
          </button>
        </div>
      </div>
    `;
  }

  const user = state.session.user;
  const meta = user.user_metadata || {};
  const discordName = meta.full_name || meta.name || meta.custom_claims?.global_name || "Discord User";
  const avatarUrl = meta.avatar_url || "";
  const linked = getLinkedPlayer();
  const poolStr = linked && Array.isArray(linked.champion_pool) ? linked.champion_pool.join(", ") : "";

  return `
    <div class="dossier-head">
      <div class="dossier-id-group">
        ${avatarUrl ? `<img src="${esc(avatarUrl)}" alt="" class="avatar-md" onerror="this.style.display='none'" />` : ""}
        <div>
          <div class="kicker">DISCORD // ${es ? "SESIÓN ACTIVA" : "ACTIVE SESSION"}</div>
          <h2 class="giant-id">${esc(discordName)}</h2>
          <div class="meta-line">
            <span class="xp-pill-on-light">${linked ? (es ? "CUENTA VINCULADA" : "LINKED ACCOUNT") : (es ? "SIN VINCULAR" : "NOT LINKED")}</span>
          </div>
        </div>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        ${linked ? `<button type="button" class="btn-brutal outline" id="goMyDossierBtn">${es ? "[ VER MI PERFIL ]" : "[ VIEW MY PROFILE ]"}</button>` : ""}
        <button type="button" class="btn-brutal outline" id="discordLogoutBtn">${es ? "[ CERRAR SESIÓN ]" : "[ SIGN OUT ]"}</button>
      </div>
    </div>

    ${linked ? `
      <div class="lab-card paper">
        <div class="kicker">${es ? "PROGRESO ACTUAL EN MEMBRANA" : "CURRENT MEMBRANA PROGRESS"}</div>
        <div style="display:flex; gap:20px; flex-wrap:wrap; font-size:12px;">
          <span><strong>${es ? "DIVISIÓN:" : "DIVISION:"}</strong> ${esc(linked.division)}</span>
          <span><strong>${es ? "RANGO:" : "RANK:"}</strong> ${esc(linked.membrana_rank)}</span>
          <span><strong>XP:</strong> ${Number(linked.xp) || 0}</span>
          <span><strong>LOL:</strong> ${esc(linked.lol_rank || "UNRANKED")}</span>
        </div>
      </div>
    ` : ""}

    <form class="lab-card" id="linkPlayerForm">
      <div class="kicker">${linked ? (es ? "EDITAR PERFIL COMPETITIVO" : "EDIT COMPETITIVE PROFILE") : (es ? "VINCULAR CUENTA DE RIOT A BLANK" : "LINK RIOT ACCOUNT TO BLANK")}</div>

      ${!linked ? `
        <div class="field-group">
          <label class="field-label" for="inviteCodeInput">${es ? "CÓDIGO DE INVITACIÓN DE BLANK *" : "BLANK INVITE CODE *"}</label>
          <input type="text" class="lab-input" id="inviteCodeInput" placeholder="BLANK-KNIGHTS-26" style="text-transform:uppercase;" required />
          <span class="field-hint">${es ? "El código valida tu acceso y asigna tu división automáticamente." : "Your invite code verifies access and assigns your division automatically."}</span>
        </div>
      ` : ""}

      <div class="grid-2">
        <div class="field-group">
          <label class="field-label" for="riotNameInput">RIOT NAME *</label>
          <input type="text" class="lab-input" id="riotNameInput" placeholder="ƒlugel" value="${esc(linked?.riot_name || "")}" required />
        </div>
        <div class="field-group">
          <label class="field-label" for="riotTagInput">RIOT TAG (${es ? "SIN #" : "NO #"}) *</label>
          <input type="text" class="lab-input" id="riotTagInput" placeholder="BLANK" value="${esc(linked?.riot_tag || "")}" required />
        </div>
      </div>

      <div class="grid-2">
        <div class="field-group">
          <label class="field-label" for="roleSelect">${es ? "ROL PRINCIPAL *" : "MAIN ROLE *"}</label>
          <select class="lab-select" id="roleSelect" required>
            ${["TOP", "JUNGLE", "MID", "ADC", "SUPPORT"].map(r => `
              <option value="${r}" ${(linked?.role || "MID") === r ? "selected" : ""}>${r}</option>
            `).join("")}
          </select>
        </div>
        <div class="field-group">
          <label class="field-label" for="poolInput">CHAMPION POOL (${es ? "SEPARADO POR COMAS" : "COMMA-SEPARATED"})</label>
          <input type="text" class="lab-input" id="poolInput" placeholder="Diana, Vex, Aurora, Neeko" value="${esc(poolStr)}" />
        </div>
      </div>

      <div id="linkFeedback" class="feedback-box"></div>

      <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:4px;">
        <button type="submit" class="btn-brutal" id="linkSubmitBtn">
          ${linked ? (es ? "[ GUARDAR CAMBIOS ]" : "[ SAVE CHANGES ]") : (es ? "[ VINCULAR CUENTA A MEMBRANA ]" : "[ LINK ACCOUNT TO MEMBRANA ]")}
        </button>
      </div>
    </form>
  `;
}

// MODULE 05 — ///2026 (LOCKED STAFF CONSOLE: ROLES, REWARDS QUEUE, HYBRID BOUNTIES, MUSIC & ENGINE)
function renderModuleStaff() {
  const es = state.lang === "es";
  const cfg = getEffectiveConfig();
  const linked = getLinkedPlayer();
  const isAuthedStaff = Boolean(state.session?.user && linked?.is_staff);
  const staffMembers = getStaffPlayers();
  const sortedRoles = [...state.staffRoles].sort((a, b) => a.sort_order - b.sort_order);

  return `
    <div class="dossier-head">
      <div>
        <div class="kicker">///2026 // SYSTEM ENGINE &amp; OPERATIONS</div>
        <h2 class="giant-id">${es ? "CONSOLA DE STAFF" : "STAFF CONSOLE"}</h2>
        <div class="meta-line">Worker: ${esc(cfg.workerUrl)} // Status: ${state.mode}</div>
      </div>
      <span class="xp-pill-on-light">${state.mode === "LIVE" ? "LIVE SYNC" : "DEMO MODE"}</span>
    </div>

    ${!isAuthedStaff ? `
      <div class="feedback-box show error">
        ${es
          ? "AVISO: Para guardar colores de etiquetas, asignar roles de Staff o aprobar recompensas necesitas tener sesión iniciada con Discord en una cuenta marcada con is_staff = true en Supabase."
          : "NOTICE: To save role colors, assign Staff roles, or approve rewards, sign in with Discord on an account marked is_staff = true in Supabase."}
      </div>
    ` : ""}

    <!-- STAFF ROLES & COLORS + MEMBER ASSIGNMENT -->
    <div class="grid-2">
      <div class="lab-card">
        <div class="kicker">${es ? "JERARQUÍA Y COLORES DE STAFF (TIPO DISCORD)" : "STAFF HIERARCHY & COLORS (DISCORD STYLE)"}</div>
        <p class="field-hint">
          ${es
            ? "Ajusta el color tipográfico de cada etiqueta en el panel lateral del Ranking."
            : "Customize the typography color of each role in the Leaderboard Staff panel."}
        </p>
        <div style="display:flex; flex-direction:column; gap:6px;" id="staffRolesEditor">
          ${sortedRoles.map((r, idx) => `
            <div class="role-config-row">
              <strong style="font-size:10.5px; color:var(--ink-muted);">${idx + 1}.</strong>
              <span class="role-preview-name" data-preview-role="${esc(r.role_name)}" style="font-weight:700; font-size:12px; color:${esc(r.color_hex)};">
                ${esc(r.role_name)}
              </span>
              <span class="role-hex-tag" data-hex-role="${esc(r.role_name)}">${esc(r.color_hex.toUpperCase())}</span>
              <input
                type="color"
                class="role-color-picker"
                data-role-color="${esc(r.role_name)}"
                data-role-order="${r.sort_order}"
                value="${esc(r.color_hex)}"
                aria-label="Color ${esc(r.role_name)}"
              />
            </div>
          `).join("")}
        </div>
        <div id="roleColorsFeedback" class="feedback-box"></div>
        <button type="button" class="btn-brutal" id="saveRoleColorsBtn">
          ${es ? "[ GUARDAR COLORES DE ETIQUETAS ]" : "[ SAVE ROLE COLORS ]"}
        </button>
      </div>

      <div class="lab-card">
        <div class="kicker">${es ? "ASIGNAR ETIQUETA A MIEMBROS DEL STAFF" : "ASSIGN LABELS TO STAFF MEMBERS"} (${staffMembers.length})</div>
        <p class="field-hint">
          ${es
            ? "Se muestran todos los perfiles con división 'Staff'. Cambia su etiqueta para ubicarlos en el panel de Elo."
            : "Showing all profiles in the 'Staff' division. Change their label to group them in the Elo panel."}
        </p>
        <div style="display:flex; flex-direction:column; gap:8px;">
          ${staffMembers.length ? staffMembers.map(m => `
            <div class="staff-assign-row">
              <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                ${m.avatar_url ? `<img src="${esc(m.avatar_url)}" alt="" class="avatar-sm" onerror="this.style.display='none'" />` : ""}
                <div>
                  <strong style="font-size:11.5px;">${esc(m.riot_name)}#${esc(m.riot_tag)}</strong>
                  <div style="font-size:10px; color:var(--ink-muted);">${esc(m.lol_rank || "UNRANKED")}</div>
                </div>
              </div>
              <select class="lab-select staff-role-assign-select" data-staff-member-id="${esc(m.id)}" style="width:auto; min-width:170px; padding:6px 8px; font-size:11px;">
                <option value="">— ${es ? "Sin etiqueta" : "No label"} —</option>
                ${sortedRoles.map(r => `
                  <option value="${esc(r.role_name)}" ${String(m.staff_role || "").toLowerCase() === r.role_name.toLowerCase() ? "selected" : ""}>
                    ${esc(r.role_name)}
                  </option>
                `).join("")}
              </select>
            </div>
          `).join("") : `
            <div style="font-size:11.5px; color:var(--ink-muted); padding:8px 0;">
              ${es ? "No hay perfiles con division = 'Staff' actualmente." : "No profiles currently have division = 'Staff'."}
            </div>
          `}
        </div>
        <div id="staffAssignFeedback" class="feedback-box"></div>
      </div>
    </div>

    <!-- REWARDS DELIVERY QUEUE + S-RANK HYBRID BOUNTY APPROVALS -->
    <div class="grid-2">
      <div class="lab-card paper">
        <div class="kicker">${es ? "COLA DE ENTREGAS PENDIENTES" : "PENDING REWARD DELIVERIES"} (${state.pendingClaims.length})</div>
        ${state.pendingClaims.length ? `
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${state.pendingClaims.map(c => {
              const pl = c.players || {};
              const rewardTitle = c.reward_name || c.reward_label || c.item_name || c.title || "Recompensa";
              const dateStr = c.created_at ? new Date(c.created_at).toLocaleDateString() : "";
              return `
                <div class="staff-assign-row">
                  <div>
                    <strong style="font-size:11.5px;">${esc(rewardTitle)}</strong>
                    <div style="font-size:10px; color:var(--ink-muted);">
                      ${esc(pl.riot_name || "Jugador")}${pl.riot_tag ? `#${esc(pl.riot_tag)}` : ""}
                      ${pl.discord_username ? ` · @${esc(pl.discord_username)}` : ""}
                      ${dateStr ? ` · ${esc(dateStr)}` : ""}
                    </div>
                  </div>
                  <button type="button" class="btn-brutal sm" data-deliver-claim="${esc(c.id)}">
                    ${es ? "[ ENTREGADO ]" : "[ DELIVERED ]"}
                  </button>
                </div>
              `;
            }).join("")}
          </div>
        ` : `
          <div style="font-size:11.5px; color:var(--ink-muted);">
            ${es ? "No hay premios pendientes de entrega." : "No pending reward deliveries."}
          </div>
        `}
        <div id="claimsFeedback" class="feedback-box"></div>
      </div>

      <div class="lab-card paper">
        <div class="kicker">${es ? "CONTRATOS RANGO S HÍBRIDOS POR APROBAR" : "S-RANK HYBRID CONTRACTS TO APPROVE"} (${state.hybridBounties.length})</div>
        ${state.hybridBounties.length ? `
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${state.hybridBounties.map(b => {
              const pl = b.players || {};
              const tpl = b.bounty_templates || {};
              return `
                <div class="staff-assign-row">
                  <div>
                    <strong style="font-size:11.5px;">${esc(tpl.title || "Contrato Híbrido")}</strong>
                    <div style="font-size:10px; color:var(--ink-muted);">
                      ${esc(pl.riot_name || "Jugador")}${pl.riot_tag ? `#${esc(pl.riot_tag)}` : ""} · ${esc(pl.division || "")} · Rango ${esc(b.rank_tier || "S")}
                    </div>
                  </div>
                  <button type="button" class="btn-brutal sm" data-approve-bounty="${esc(b.id)}">
                    ${es ? "[ APROBAR ]" : "[ APPROVE ]"}
                  </button>
                </div>
              `;
            }).join("")}
          </div>
        ` : `
          <div style="font-size:11.5px; color:var(--ink-muted);">
            ${es ? "Sin contratos híbridos pendientes de validación." : "No hybrid contracts awaiting validation."}
          </div>
        `}
        <div id="bountyApproveFeedback" class="feedback-box"></div>
      </div>
    </div>

    <!-- PROFILE MUSIC REQUESTS QUEUE -->
    <div class="lab-card paper">
      <div class="kicker">${es ? "SOLICITUDES DE MÚSICA DE PERFIL (YOUTUBE → AUDIO)" : "PROFILE MUSIC REQUESTS (YOUTUBE → AUDIO)"} (${state.musicRequests.length})</div>
      <p class="field-hint">
        ${es
          ? "Sube el .mp3 a membrana/assets/music/ y pega la ruta relativa al perfil (ej. ../assets/music/tema.mp3) antes de aprobar."
          : "Upload the .mp3 to membrana/assets/music/ and paste the path relative to the profile (e.g. ../assets/music/track.mp3) before approving."}
      </p>
      ${state.musicRequests.length ? `
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${state.musicRequests.map(req => {
            const pl = req.players || {};
            const dateStr = req.created_at ? new Date(req.created_at).toLocaleDateString() : "";
            return `
              <div class="staff-assign-row" style="flex-direction:column; align-items:stretch; gap:8px;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
                  <div>
                    <strong style="font-size:11.5px;">
                      ${esc(pl.riot_name || "Jugador")}${pl.riot_tag ? `#${esc(pl.riot_tag)}` : ""}
                      ${pl.discord_username ? ` · @${esc(pl.discord_username)}` : ""}
                    </strong>
                    <div style="font-size:10px; color:var(--ink-muted);">
                      ${req.requested_title ? `${esc(req.requested_title)} · ` : ""}${esc(dateStr)}
                    </div>
                  </div>
                  <a href="${esc(req.youtube_url)}" target="_blank" rel="noopener noreferrer" class="btn-brutal outline sm">
                    [ ABRIR YOUTUBE ↗ ]
                  </a>
                </div>
                <div style="display:grid; grid-template-columns:1.3fr 1fr auto auto; gap:6px; align-items:center;">
                  <input
                    type="text"
                    class="lab-input"
                    data-music-url="${esc(req.id)}"
                    placeholder="../assets/music/archivo.mp3"
                    style="padding:6px 8px; font-size:11px;"
                  />
                  <input
                    type="text"
                    class="lab-input"
                    data-music-title="${esc(req.id)}"
                    value="${esc(req.requested_title || "")}"
                    placeholder="${es ? "Título final" : "Final title"}"
                    style="padding:6px 8px; font-size:11px;"
                  />
                  <button type="button" class="btn-brutal sm" data-approve-music="${esc(req.id)}">
                    ${es ? "[ APROBAR ]" : "[ APPROVE ]"}
                  </button>
                  <button type="button" class="btn-brutal outline sm" data-reject-music="${esc(req.id)}">
                    ${es ? "[ RECHAZAR ]" : "[ REJECT ]"}
                  </button>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      ` : `
        <div style="font-size:11.5px; color:var(--ink-muted);">
          ${es ? "No hay solicitudes de música pendientes." : "No pending music requests."}
        </div>
      `}
      <div id="musicRequestsFeedback" class="feedback-box"></div>
    </div>

    <!-- SYNC TRIGGER & CONNECTION OVERRIDES -->
    <div class="grid-2">
      <div class="lab-card dark">
        <div class="kicker">${es ? "DISPARADOR MANUAL DE SINCRONIZACIÓN" : "MANUAL SYNC TRIGGER"}</div>
        <p style="font-size:11px; color:#D4D4D4;">
          ${es
            ? "Ingresa tu SYNC_SECRET para ejecutar membrana-engine al instante y refrescar partidas de Riot."
            : "Enter your SYNC_SECRET to run membrana-engine immediately and refresh Riot matches."}
        </p>
        <input type="password" class="lab-input" id="syncSecretInput" placeholder="SYNC_SECRET" />
        <button type="button" class="btn-brutal inverted" id="runSyncBtn">[ RUN SYNC ]</button>
        <div id="syncOutputWrap" style="display:none;"></div>
      </div>

      <div class="lab-card">
        <div class="kicker">${es ? "OVERRIDES DE CONEXIÓN (LOCALSTORAGE)" : "CONNECTION OVERRIDES (LOCALSTORAGE)"}</div>
        <div class="field-group">
          <label class="field-label" for="ovUrl">SUPABASE_URL</label>
          <input type="text" class="lab-input" id="ovUrl" value="${esc(localStorage.getItem("membrana_sb_url") || cfg.url)}" />
        </div>
        <div class="field-group">
          <label class="field-label" for="ovKey">SUPABASE_ANON_KEY</label>
          <input type="password" class="lab-input" id="ovKey" placeholder="eyJ..." value="${esc(localStorage.getItem("membrana_sb_key") || "")}" />
        </div>
        <div class="field-group">
          <label class="field-label" for="ovWorker">WORKER_URL</label>
          <input type="text" class="lab-input" id="ovWorker" value="${esc(localStorage.getItem("membrana_worker_url") || cfg.workerUrl)}" />
        </div>
        <div id="ovFeedback" class="feedback-box"></div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn-brutal" id="saveOvBtn" style="flex:1;">${es ? "[ GUARDAR Y RECONECTAR ]" : "[ SAVE & RECONNECT ]"}</button>
          <button type="button" class="btn-brutal outline" id="resetOvBtn">${es ? "[ RESETEAR ]" : "[ RESET ]"}</button>
        </div>
      </div>
    </div>

    <!-- RANK SCALE & ROLE THRESHOLDS -->
    <div class="grid-2">
      <div class="lab-card">
        <div class="kicker">${es ? "ESCALA DE RANGOS MEMBRANA (E → S)" : "MEMBRANA RANK SCALE (E → S)"}</div>
        <div class="table-wrap">
          <table class="lab-table">
            <thead>
              <tr><th>RANK</th><th>XP RANGE</th></tr>
            </thead>
            <tbody>
              ${RANK_TIERS.map(t => `
                <tr>
                  <td><span class="rank-emblem-sm">${t.rank}</span></td>
                  <td>${t.range}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="lab-card">
        <div class="kicker">${es ? "UMBRALES AUTOMÁTICOS POR ROL" : "AUTOMATED ROLE THRESHOLDS"}</div>
        <div class="table-wrap">
          <table class="lab-table">
            <thead>
              <tr><th>ROLE</th><th>CS/MIN</th><th>VISION</th><th>DEATHS</th><th>POOL</th></tr>
            </thead>
            <tbody>
              ${ROLE_RULES.map(r => `
                <tr>
                  <td><strong>${r.role}</strong></td>
                  <td>${r.cs}</td>
                  <td>${r.vision}</td>
                  <td>${r.deaths}</td>
                  <td>${r.pool}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

/* ==========================================================================
   10. ROUTER & MODULE EVENT BINDINGS
   ========================================================================== */
const MODULE_MAP = {
  profile: { code: "MODULE 01 // SYSTEM #0653 — PROFILE", render: renderModuleProfile },
  quests:  { code: "MODULE 02 // WARNING — ACTIVE QUESTS", render: renderModuleQuests },
  roster:  { code: "MODULE 03 // M-BLNK-26 — ROSTERS", render: renderModuleRoster },
  discord: { code: "MODULE 04 // BLANK — DISCORD ACCESS", render: renderModuleDiscord },
  staff:   { code: "MODULE 05 // ///2026 — STAFF CONSOLE", render: renderModuleStaff }
};

function openProfilePage(playerId = null) {
  const url = playerId ? `./perfil/?player=${encodeURIComponent(playerId)}` : "./perfil/";
  const sweep = document.getElementById("pageSweep");
  if (sweep) {
    sweep.classList.add("active");
    setTimeout(() => { window.location.href = url; }, 320);
  } else {
    window.location.href = url;
  }
}

async function navigate(route, playerId = null) {
  hideDivisionTooltip();
  if (route === "profile") {
    openProfilePage(playerId);
    return;
  }
  if (route === "staff" && !state.staffUnlocked) {
    return;
  }
  state.currentRoute = MODULE_MAP[route] ? route : "poster";
  if (state.currentRoute === "staff") {
    await loadStaffConsoleData();
  }
  renderCurrentView();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

window.addEventListener("pageshow", () => {
  const sweep = document.getElementById("pageSweep");
  if (sweep) sweep.classList.remove("active");
});

function renderCurrentView() {
  updateTopBar();
  updatePosterCards();

  const posterEl = document.getElementById("posterView");
  const moduleEl = document.getElementById("moduleView");

  if (state.currentRoute === "poster" || !MODULE_MAP[state.currentRoute]) {
    posterEl.classList.remove("hidden");
    moduleEl.classList.remove("active");
    requestAnimationFrame(drawHalftoneOrchid);
    return;
  }

  const mod = MODULE_MAP[state.currentRoute];
  posterEl.classList.add("hidden");
  moduleEl.classList.add("active");
  document.getElementById("moduleCode").textContent = mod.code;
  document.getElementById("moduleBody").innerHTML = mod.render();
  bindModuleEvents(state.currentRoute);
}

function bindModuleEvents(route) {
  if (route === "quests") {
    document.querySelectorAll("[data-qdiv]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.questDivision = btn.getAttribute("data-qdiv");
        renderCurrentView();
      });
    });
    document.querySelectorAll("[data-open-player]").forEach(card => {
      card.addEventListener("click", () => {
        navigate("profile", card.getAttribute("data-open-player"));
      });
    });
  }

  if (route === "roster") {
    document.querySelectorAll("[data-rdiv]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.rosterDivision = btn.getAttribute("data-rdiv");
        renderCurrentView();
      });
    });
    document.querySelectorAll("[data-open-player]").forEach(el => {
      el.addEventListener("click", () => {
        navigate("profile", el.getAttribute("data-open-player"));
      });
    });
    document.querySelectorAll("[data-div-tooltip]").forEach(el => {
      el.addEventListener("mouseenter", showDivisionTooltip);
      el.addEventListener("mousemove", (e) => positionDivisionTooltip(e.clientX, e.clientY));
      el.addEventListener("mouseleave", hideDivisionTooltip);
    });
  }

  if (route === "discord") {
    const loginBtn = document.getElementById("discordOAuthBtn");
    if (loginBtn && supabaseClient) {
      loginBtn.addEventListener("click", async () => {
        loginBtn.disabled = true;
        await supabaseClient.auth.signInWithOAuth({
          provider: "discord",
          options: { redirectTo: window.location.origin + window.location.pathname }
        });
      });
    }

    const logoutBtn = document.getElementById("discordLogoutBtn");
    if (logoutBtn && supabaseClient) {
      logoutBtn.addEventListener("click", async () => {
        await supabaseClient.auth.signOut();
        state.session = null;
        state.autoOnboarded = false;
        renderCurrentView();
      });
    }

    const dossierBtn = document.getElementById("goMyDossierBtn");
    if (dossierBtn) {
      dossierBtn.addEventListener("click", () => navigate("profile"));
    }

    const form = document.getElementById("linkPlayerForm");
    if (form && supabaseClient) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fb = document.getElementById("linkFeedback");
        const submitBtn = document.getElementById("linkSubmitBtn");
        const linked = getLinkedPlayer();

        const riotName = document.getElementById("riotNameInput").value.trim();
        const riotTag = document.getElementById("riotTagInput").value.trim().replace(/^#+/, "");
        const role = document.getElementById("roleSelect").value;
        const poolRaw = document.getElementById("poolInput").value;
        const championPool = poolRaw.split(",").map(s => s.trim()).filter(Boolean);
        const inviteInput = document.getElementById("inviteCodeInput");
        const inviteCode = inviteInput ? inviteInput.value.trim().toUpperCase() : null;

        fb.className = "feedback-box show";
        fb.textContent = state.lang === "es" ? "Guardando perfil..." : "Saving profile...";
        submitBtn.disabled = true;

        try {
          const { data, error } = await supabaseClient.rpc("link_discord_player", {
            p_riot_name: riotName,
            p_riot_tag: riotTag,
            p_role: role,
            p_champion_pool: championPool,
            p_invite_code: linked ? null : inviteCode
          });

          if (error) throw error;

          await loadData();
          if (data?.player_id) state.selectedPlayerId = data.player_id;
          renderCurrentView();

          const nextFb = document.getElementById("linkFeedback");
          if (nextFb) {
            nextFb.className = "feedback-box show success";
            nextFb.textContent = state.lang === "es"
              ? `LISTO // División: ${data?.division || "BLANK"}. Tu perfil ya está activo en Membrana.`
              : `SUCCESS // Division: ${data?.division || "BLANK"}. Your profile is now active in Membrana.`;
          }
        } catch (err) {
          fb.className = "feedback-box show error";
          fb.textContent = err?.message || "Error al vincular la cuenta.";
          submitBtn.disabled = false;
        }
      });
    }
  }

  if (route === "staff") {
    // Vista previa en vivo de colores tipográficos de Staff
    document.querySelectorAll("[data-role-color]").forEach(picker => {
      picker.addEventListener("input", () => {
        const roleName = picker.getAttribute("data-role-color");
        const hex = picker.value.toUpperCase();
        const preview = Array.from(document.querySelectorAll("[data-preview-role]"))
          .find(el => el.getAttribute("data-preview-role") === roleName);
        const hexTag = Array.from(document.querySelectorAll("[data-hex-role]"))
          .find(el => el.getAttribute("data-hex-role") === roleName);
        if (preview) preview.style.color = hex;
        if (hexTag) hexTag.textContent = hex;
      });
    });

    // Guardar colores en Supabase
    const saveColorsBtn = document.getElementById("saveRoleColorsBtn");
    if (saveColorsBtn && supabaseClient) {
      saveColorsBtn.addEventListener("click", async () => {
        const fb = document.getElementById("roleColorsFeedback");
        saveColorsBtn.disabled = true;
        fb.className = "feedback-box show";
        fb.textContent = "Guardando colores...";

        const pickers = Array.from(document.querySelectorAll("[data-role-color]"));
        let failedMsg = null;

        for (const p of pickers) {
          const roleName = p.getAttribute("data-role-color");
          const sortOrder = Number(p.getAttribute("data-role-order")) || 99;
          const hex = p.value.toUpperCase();
          const { data, error } = await supabaseClient.rpc("staff_update_role_config", {
            p_role_name: roleName,
            p_color_hex: hex,
            p_sort_order: sortOrder
          });
          if (error || !data?.ok) {
            failedMsg = data?.error || error?.message || "Error al guardar colores.";
            break;
          }
        }

        saveColorsBtn.disabled = false;
        if (failedMsg) {
          fb.className = "feedback-box show error";
          fb.textContent = failedMsg;
          return;
        }

        await loadData();
        fb.className = "feedback-box show success";
        fb.textContent = "Colores de etiquetas guardados correctamente.";
      });
    }

    // Asignar etiqueta a miembro del Staff
    document.querySelectorAll("[data-staff-member-id]").forEach(sel => {
      sel.addEventListener("change", async () => {
        if (!supabaseClient) return;
        const fb = document.getElementById("staffAssignFeedback");
        const playerId = sel.getAttribute("data-staff-member-id");
        const newRole = sel.value;

        fb.className = "feedback-box show";
        fb.textContent = "Actualizando etiqueta...";

        const { data, error } = await supabaseClient.rpc("staff_assign_member_role", {
          p_player_id: playerId,
          p_staff_role: newRole
        });

        if (error || !data?.ok) {
          fb.className = "feedback-box show error";
          fb.textContent = data?.error || error?.message || "No se pudo actualizar la etiqueta.";
          return;
        }

        await loadData();
        fb.className = "feedback-box show success";
        fb.textContent = `Etiqueta actualizada a "${newRole || "Sin etiqueta"}".`;
      });
    });

    // Marcar premio como entregado
    document.querySelectorAll("[data-deliver-claim]").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (!supabaseClient) return;
        if (!confirm("¿Marcar esta recompensa como entregada?")) return;
        const fb = document.getElementById("claimsFeedback");
        const claimId = btn.getAttribute("data-deliver-claim");
        btn.disabled = true;

        const { data, error } = await supabaseClient.rpc("staff_deliver_reward", { p_claim_id: claimId });
        if (error || !data?.ok) {
          btn.disabled = false;
          fb.className = "feedback-box show error";
          fb.textContent = data?.error || error?.message || "No se pudo actualizar el premio.";
          return;
        }

        await loadStaffConsoleData();
        renderCurrentView();
      });
    });

    // Aprobar contrato híbrido Rango S
    document.querySelectorAll("[data-approve-bounty]").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (!supabaseClient) return;
        if (!confirm("¿Aprobar este contrato semanal Rango S y liberar su Caja Misteriosa?")) return;
        const fb = document.getElementById("bountyApproveFeedback");
        const bountyId = btn.getAttribute("data-approve-bounty");
        btn.disabled = true;

        const { data, error } = await supabaseClient.rpc("staff_approve_bounty", { p_bounty_id: bountyId });
        if (error || !data?.ok) {
          btn.disabled = false;
          fb.className = "feedback-box show error";
          fb.textContent = data?.error || error?.message || "No se pudo aprobar el contrato.";
          return;
        }

        await loadStaffConsoleData();
        renderCurrentView();
      });
    });

    // Aprobar solicitud de música de perfil
    document.querySelectorAll("[data-approve-music]").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (!supabaseClient) return;
        const reqId = btn.getAttribute("data-approve-music");
        const fb = document.getElementById("musicRequestsFeedback");
        const urlInput = document.querySelector(`[data-music-url="${CSS.escape(reqId)}"]`);
        const titleInput = document.querySelector(`[data-music-title="${CSS.escape(reqId)}"]`);

        const audioUrl = (urlInput?.value || "").trim();
        const title = (titleInput?.value || "").trim();

        if (!audioUrl) {
          fb.className = "feedback-box show error";
          fb.textContent = "Pega la ruta del archivo de audio (ej. ../assets/music/tema.mp3) antes de aprobar.";
          urlInput?.focus();
          return;
        }

        btn.disabled = true;
        fb.className = "feedback-box show";
        fb.textContent = "Aprobando canción...";

        const { data, error } = await supabaseClient.rpc("staff_resolve_music_request", {
          p_request_id: reqId,
          p_approve: true,
          p_audio_url: audioUrl,
          p_title: title || null
        });

        if (error || !data?.ok) {
          btn.disabled = false;
          fb.className = "feedback-box show error";
          fb.textContent = data?.error || error?.message || "No se pudo aprobar la canción.";
          return;
        }

        await loadData();
        await loadStaffConsoleData();
        renderCurrentView();
      });
    });

    // Rechazar solicitud de música de perfil
    document.querySelectorAll("[data-reject-music]").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (!supabaseClient) return;
        if (!confirm("¿Rechazar esta solicitud de música?")) return;
        const reqId = btn.getAttribute("data-reject-music");
        const fb = document.getElementById("musicRequestsFeedback");
        btn.disabled = true;

        const { data, error } = await supabaseClient.rpc("staff_resolve_music_request", {
          p_request_id: reqId,
          p_approve: false,
          p_audio_url: null,
          p_title: null
        });

        if (error || !data?.ok) {
          btn.disabled = false;
          fb.className = "feedback-box show error";
          fb.textContent = data?.error || error?.message || "No se pudo rechazar la solicitud.";
          return;
        }

        await loadStaffConsoleData();
        renderCurrentView();
      });
    });

    // Disparador manual del Worker
    const runBtn = document.getElementById("runSyncBtn");
    if (runBtn) {
      runBtn.addEventListener("click", async () => {
        const secret = document.getElementById("syncSecretInput").value.trim();
        const out = document.getElementById("syncOutputWrap");
        const cfg = getEffectiveConfig();
        if (!secret) {
          out.style.display = "block";
          out.innerHTML = `<div class="feedback-box show error">${state.lang === "es" ? "Ingresa SYNC_SECRET." : "Enter SYNC_SECRET."}</div>`;
          return;
        }

        const syncUrl = `${cfg.workerUrl}/?secret=${encodeURIComponent(secret)}`;
        out.style.display = "block";
        out.innerHTML = `<pre class="json-pre">RUNNING SYNC...</pre>`;

        try {
          const res = await fetch(syncUrl);
          const text = await res.text();
          let pretty = text;
          try { pretty = JSON.stringify(JSON.parse(text), null, 2); } catch (_) {}
          out.innerHTML = `<pre class="json-pre">${esc(pretty)}</pre>`;
          await loadData();
        } catch (err) {
          out.innerHTML = `
            <div class="feedback-box show error" style="margin-bottom:8px;">
              ${state.lang === "es"
                ? "El navegador bloqueó la respuesta directa por CORS. Abre el enlace directo para disparar el Worker:"
                : "Browser blocked direct response (CORS). Open the direct link to trigger the Worker:"}
            </div>
            <a href="${esc(syncUrl)}" target="_blank" rel="noopener noreferrer" class="btn-brutal inverted" style="width:100%;">
              [ OPEN WORKER SYNC IN NEW TAB ↗ ]
            </a>
          `;
        }
      });
    }

    const saveOv = document.getElementById("saveOvBtn");
    if (saveOv) {
      saveOv.addEventListener("click", async () => {
        const u = document.getElementById("ovUrl").value.trim().replace(/\/+$/, "");
        const k = document.getElementById("ovKey").value.trim();
        const w = document.getElementById("ovWorker").value.trim().replace(/\/+$/, "");
        if (u) localStorage.setItem("membrana_sb_url", u);
        if (k) localStorage.setItem("membrana_sb_key", k);
        if (w) localStorage.setItem("membrana_worker_url", w);

        initSupabaseClient();
        await loadData();
        await loadStaffConsoleData();
        renderCurrentView();
        const fb = document.getElementById("ovFeedback");
        if (fb) {
          fb.className = `feedback-box show ${state.mode === "LIVE" ? "success" : "error"}`;
          fb.textContent = state.mode === "LIVE"
            ? `CONECTADO A SUPABASE // ${state.players.length} perfiles cargados.`
            : "No se pudo conectar. Verifica SUPABASE_URL y SUPABASE_ANON_KEY.";
        }
      });
    }

    const resetOv = document.getElementById("resetOvBtn");
    if (resetOv) {
      resetOv.addEventListener("click", async () => {
        localStorage.removeItem("membrana_sb_url");
        localStorage.removeItem("membrana_sb_key");
        localStorage.removeItem("membrana_worker_url");
        initSupabaseClient();
        await loadData();
        await loadStaffConsoleData();
        renderCurrentView();
      });
    }
  }
}

/* ==========================================================================
   11. GLOBAL LISTENERS & BOOTSTRAP
   ========================================================================== */
document.querySelectorAll("[data-route]").forEach(btn => {
  btn.addEventListener("click", () => navigate(btn.getAttribute("data-route")));
});

document.getElementById("brandHomeBtn").addEventListener("click", () => navigate("poster"));
document.getElementById("backPosterBtn").addEventListener("click", () => navigate("poster"));
document.getElementById("authTopBtn").addEventListener("click", () => navigate("discord"));

const toggleLanguage = () => {
  state.lang = state.lang === "es" ? "en" : "es";
  renderCurrentView();
};
document.getElementById("langTopBtn").addEventListener("click", toggleLanguage);
document.getElementById("moduleLangBtn").addEventListener("click", toggleLanguage);

// Hidden Staff Gate Toggle
document.getElementById("orbitTrigger").addEventListener("click", () => {
  const gate = document.getElementById("secretGate");
  const willExpand = !gate.classList.contains("expanded");
  gate.classList.toggle("expanded", willExpand);
  if (willExpand) renderSecretPanel();
});

// Access Denied Modal Close
const deniedOverlay = document.getElementById("deniedOverlay");
document.getElementById("closeDeniedBtn").addEventListener("click", () => {
  deniedOverlay.classList.remove("show");
});
deniedOverlay.addEventListener("click", (e) => {
  if (e.target === deniedOverlay) deniedOverlay.classList.remove("show");
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (deniedOverlay.classList.contains("show")) {
      deniedOverlay.classList.remove("show");
      return;
    }
    if (state.currentRoute !== "poster") {
      navigate("poster");
    }
  }
});

window.addEventListener("resize", () => {
  if (state.currentRoute === "poster") {
    drawHalftoneOrchid();
  }
});

window.onload = async function () {
  initSupabaseClient();
  await loadData();
  checkAutoOnboarding();
  const hashRoute = window.location.hash.replace("#", "").trim();
  if (hashRoute && MODULE_MAP[hashRoute] && hashRoute !== "profile" && hashRoute !== "staff") {
    state.currentRoute = hashRoute;
  }
  renderCurrentView();
};
