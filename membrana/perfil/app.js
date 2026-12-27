/* ==========================================================================
0. CONFIGURACIÓN, TEMAS POR ELO, TIERS Y CATÁLOGO DE FONDOS
   ========================================================================== */
const MEMBRANA_CONFIG = {
  SUPABASE_URL: "https://wjelgbvmutdkyfagbgdl.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndqZWxnYnZtdXRka3lmYWdiZ2RsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1NDMwODQsImV4cCI6MjExMzExOTA4NH0.oH06sWyVvXkc1VQok43FqyaKHToMTic9uKifwmb2NKg"
};

const ELO_THEMES = [
  { id: "editorial",   name: "Editorial",   reqLabel: "Base · Todos",  minLevel: 1, colors: ["#FFFFFF", "#EAECEF", "#0A0A0A"] },
  { id: "emerald",     name: "Esmeralda",   reqLabel: "Esmeralda+",    minLevel: 2, colors: ["#0B1210", "#14241E", "#10B981"] },
  { id: "diamond",     name: "Diamante",    reqLabel: "Diamante+",     minLevel: 3, colors: ["#09101C", "#13223A", "#38BDF8"] },
  { id: "master",      name: "Master",      reqLabel: "Master+",       minLevel: 4, colors: ["#0E0916", "#1E1430", "#A855F7"] },
  { id: "grandmaster", name: "Grandmaster", reqLabel: "Grandmaster+",  minLevel: 5, colors: ["#11090B", "#261317", "#E11D48"] },
  { id: "challenger",  name: "Challenger",  reqLabel: "Challenger",    minLevel: 6, colors: ["#090A0E", "#181B26", "#F5C542"] }
];

const POOL_TIERS = [
  { key: "S", tagEs: "MAIN",        tagEn: "MAIN" },
  { key: "A", tagEs: "COMFORT",     tagEn: "COMFORT" },
  { key: "B", tagEs: "SITUACIONAL", tagEn: "SITUATIONAL" },
  { key: "C", tagEs: "POCKET",      tagEn: "POCKET" }
];

const CURATED_BACKGROUNDS = [
  { id: "none", name: "Sin fondo", url: "" }
];

const RANK_TIERS = [
  { rank: "E", min: 0,    max: 500,  stars: 1 },
  { rank: "D", min: 500,  max: 1500, stars: 2 },
  { rank: "C", min: 1500, max: 3000, stars: 3 },
  { rank: "B", min: 3000, max: 5500, stars: 4 },
  { rank: "A", min: 5500, max: 9000, stars: 5 },
  { rank: "S", min: 9000, max: 9000, stars: 5 }
];

const CHAMP_FALLBACK = {
  bardo: "Bard",
  wukong: "MonkeyKing",
  xinzhao: "XinZhao",
  jarvaniv: "JarvanIV",
  leesin: "LeeSin",
  aurelionsol: "AurelionSol",
  masteryi: "MasterYi",
  maestroyi: "MasterYi",
  missfortune: "MissFortune",
  tahmkench: "TahmKench",
  twistedfate: "TwistedFate",
  drmundo: "DrMundo",
  kogmaw: "KogMaw",
  khazix: "Khazix",
  reksai: "RekSai",
  velkoz: "Velkoz",
  kaisa: "Kaisa",
  belveth: "Belveth",
  ksante: "KSante",
  chogath: "Chogath",
  renataglasc: "Renata",
  nunuwillump: "Nunu",
  nunu: "Nunu",
  leblanc: "Leblanc",
  fiddlesticks: "Fiddlesticks"
};

const I18N = {
  es: {
    navHome: "Inicio",
    navQuests: "Misiones",
    navRosters: "Rosters",
    navProfile: "Perfil",
    navMyProfile: "MI PERFIL"
  },
  en: {
    navHome: "Home",
    navQuests: "Quests",
    navRosters: "Rosters",
    navProfile: "Profile",
    navMyProfile: "MY PROFILE"
  }
};

/* ==========================================================================
1. ESTADO GLOBAL Y CLIENTE SUPABASE
   ========================================================================== */
let client = null;

const state = {
  lang: "es",
  session: null,
  player: null,
  activeQuest: null,
  rankPos: 0,
  rankTotal: 0,
  emptyReason: null,
  selectedChamp: null,
  ddVersion: "15.24.1",
  ddChampions: {},
  ddChampList: [],
  skinCache: {},
  backgrounds: [...CURATED_BACKGROUNDS],
  // Extras exclusivos del dueño del perfil
  weeklyBounty: null,
  loot: { hextech_fragments: 0, skin_fragments: 0, reroll_tokens: 0 },
  cosmetics: [],
  musicRequest: null,
  // Borrador en vivo del modal de personalización
  draft: {
    theme: "editorial",
    bgUrl: "",
    championSkins: {},
    activeSkinChamp: ""
  },
  // Estado del modal de Tier List de Champion Pool
  poolModal: {
    editing: false,
    tiers: { S: [], A: [], B: [], C: [] },
    search: ""
  }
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
2. UTILIDADES (XSS, ELO, RANGOS, TIERS, DATA DRAGON)
   ========================================================================== */
function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeChampKey(name) {
  return String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function resolveChampId(name) {
  const key = normalizeChampKey(name);
  if (!key) return "";
  if (state.ddChampions[key]) return state.ddChampions[key];
  if (CHAMP_FALLBACK[key]) return CHAMP_FALLBACK[key];
  const clean = String(name || "").trim().replace(/[^a-zA-Z0-9]/g, "");
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : "";
}

function getSkinSplashUrl(champId, skinNum = 0) {
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${encodeURIComponent(champId)}_${Number(skinNum) || 0}.jpg`;
}

function getChampIconUrl(champId) {
  return `https://ddragon.leagueoflegends.com/cdn/${state.ddVersion}/img/champion/${encodeURIComponent(champId)}.png`;
}

function getSavedSkinNum(player, champName, skinsMapOverride = null) {
  const map = skinsMapOverride || (player?.champion_skins && typeof player.champion_skins === "object" ? player.champion_skins : {});
  const champId = resolveChampId(champName);
  if (champId && map[champId] !== undefined) return Number(map[champId]) || 0;
  if (champName && map[champName] !== undefined) return Number(map[champName]) || 0;
  return 0;
}

function buildPlayerTierMap(player) {
  const tiers = { S: [], A: [], B: [], C: [] };
  const seen = new Set();
  const rawTiers = player?.champion_tiers && typeof player.champion_tiers === "object" ? player.champion_tiers : {};
  let hasExplicitTiers = false;

  for (const t of POOL_TIERS) {
    const arr = Array.isArray(rawTiers[t.key]) ? rawTiers[t.key] : [];
    for (const rawName of arr) {
      const clean = String(rawName || "").trim();
      const key = normalizeChampKey(resolveChampId(clean) || clean);
      if (!clean || !key || seen.has(key)) continue;
      seen.add(key);
      tiers[t.key].push(clean);
      hasExplicitTiers = true;
    }
  }

  const legacyPool = Array.isArray(player?.champion_pool) ? player.champion_pool : [];
  for (const rawName of legacyPool) {
    const clean = String(rawName || "").trim();
    const key = normalizeChampKey(resolveChampId(clean) || clean);
    if (!clean || !key || seen.has(key)) continue;
    seen.add(key);
    if (!hasExplicitTiers) {
      if (tiers.S.length < 4) tiers.S.push(clean);
      else tiers.A.push(clean);
    } else {
      tiers.C.push(clean);
    }
  }

  return tiers;
}

function flattenTierMap(tiers) {
  const out = [];
  const seen = new Set();
  for (const t of POOL_TIERS) {
    for (const name of (tiers[t.key] || [])) {
      const clean = String(name || "").trim();
      const key = normalizeChampKey(resolveChampId(clean) || clean);
      if (!clean || !key || seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

function getOrderedPool(player) {
  return flattenTierMap(buildPlayerTierMap(player));
}

function isStaffPlayer(player) {
  if (!player) return false;
  return Boolean(player.is_staff) || String(player.division || "").trim().toUpperCase() === "STAFF";
}

function isCeoPlayer(player) {
  if (!player) return false;
  return /\bCEO\b/i.test(String(player.staff_role || "").trim());
}

function isOwner(player) {
  return Boolean(
    state.session?.user &&
    player &&
    player.user_id &&
    player.user_id === state.session.user.id
  );
}

function getEloGateNotice(player) {
  if (!player || isStaffPlayer(player)) return null;
  const xp = Number(player.xp) || 0;
  const rank = String(player.membrana_rank || "E").toUpperCase();
  if (xp >= 9000 && rank !== "S") return "ASCENSO A S EN ESPERA · REQUIERE GM / CHALLENGER";
  if (xp >= 5500 && !["A", "S"].includes(rank)) return "ASCENSO A A EN ESPERA · REQUIERE MASTER";
  if (xp >= 3000 && !["B", "A", "S"].includes(rank)) return "ASCENSO A B EN ESPERA · REQUIERE DIAMANTE IV";
  return null;
}

function getLolRankScore(lolRank) {
  const str = String(lolRank || "").toUpperCase();
  const tiers = [
    ["CHALLENGER", 10000000],
    ["GRANDMASTER", 9000000],
    ["GRAND MASTER", 9000000],
    ["MASTER", 8000000],
    ["DIAMOND", 7000000],
    ["DIAMANTE", 7000000],
    ["EMERALD", 6000000],
    ["ESMERALDA", 6000000],
    ["PLATINUM", 5000000],
    ["PLATINO", 5000000],
    ["GOLD", 4000000],
    ["ORO", 4000000],
    ["SILVER", 3000000],
    ["PLATA", 3000000],
    ["BRONZE", 2000000],
    ["BRONCE", 2000000],
    ["IRON", 1000000],
    ["HIERRO", 1000000]
  ];

  let tierScore = 0;
  for (const [name, score] of tiers) {
    if (str.includes(name)) {
      tierScore = score;
      break;
    }
  }
  if (!tierScore) return 0;

  let divScore = 0;
  if (/\bIV\b/.test(str)) divScore = 10000;
  else if (/\bIII\b/.test(str)) divScore = 20000;
  else if (/\bII\b/.test(str)) divScore = 30000;
  else if (/\bI\b/.test(str)) divScore = 40000;

  const lpMatch = str.match(/(\d+)\s*LP/);
  const lp = lpMatch ? Number(lpMatch[1]) : 0;

  return tierScore + divScore + lp;
}

function getEloUnlockLevel(player) {
  if (!player) return 1;
  if (isStaffPlayer(player)) return 6;
  const elo = String(player.lol_rank || "").toUpperCase();
  if (elo.includes("CHALLENGER")) return 6;
  if (elo.includes("GRANDMASTER") || elo.includes("GRAND MASTER")) return 5;
  if (elo.includes("MASTER")) return 4;
  if (elo.includes("DIAMOND") || elo.includes("DIAMANTE")) return 3;
  if (elo.includes("EMERALD") || elo.includes("ESMERALDA")) return 2;
  return 1;
}

function getRankProgress(xp, currentRank) {
  const val = Number(xp) || 0;
  const r = String(currentRank || "E").toUpperCase();
  const idx = RANK_TIERS.findIndex(t => t.rank === r);
  const tier = RANK_TIERS[idx >= 0 ? idx : 0];
  if (tier.rank === "S") {
    return { rank: "S", pct: 100, stars: 5, text: `${val} XP · MAX`, nextRank: "S" };
  }
  const next = RANK_TIERS[idx + 1] || tier;
  const pct = Math.min(100, Math.max(0, Math.round(((val - tier.min) / Math.max(1, tier.max - tier.min)) * 100)));
  return { rank: tier.rank, pct, stars: tier.stars, text: `${val} / ${tier.max} XP → ${next.rank}`, nextRank: next.rank };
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

function buildLeagueOfGraphsUrl(player) {
  const region = String(player?.region || "lan").toLowerCase();
  const name = encodeURIComponent(String(player?.riot_name || "").trim());
  const tag = encodeURIComponent(String(player?.riot_tag || "").trim());
  return `https://www.leagueofgraphs.com/summoner/${region}/${name}-${tag}`;
}

function isValidYoutubeUrl(url) {
  return /^(https?:\/\/)?(www\.|m\.|music\.)?(youtube\.com\/(watch\?v=|shorts\/|embed\/)|youtu\.be\/)[\w-]{6,}/i.test(String(url || "").trim());
}

/* ==========================================================================
3. DATA DRAGON & CATÁLOGO EXTERNO DE FONDOS
   ========================================================================== */
async function initDataDragon() {
  try {
    const vRes = await fetch("https://ddragon.leagueoflegends.com/api/versions.json");
    if (vRes.ok) {
      const versions = await vRes.json();
      if (Array.isArray(versions) && versions[0]) state.ddVersion = versions[0];
    }
    const cRes = await fetch(`https://ddragon.leagueoflegends.com/cdn/${state.ddVersion}/data/en_US/champion.json`);
    if (cRes.ok) {
      const json = await cRes.json();
      const map = {};
      const list = [];
      Object.values(json.data || {}).forEach(c => {
        map[normalizeChampKey(c.id)] = c.id;
        map[normalizeChampKey(c.name)] = c.id;
        list.push({ id: c.id, name: c.name });
      });
      list.sort((a, b) => a.name.localeCompare(b.name));
      state.ddChampions = map;
      state.ddChampList = list;
    }
  } catch (_) {
    // Fallback dictionary handles resolution cleanly if offline
  }
}

async function loadBackgroundCatalog() {
  try {
    const res = await fetch("../assets/bg/catalog.json", { cache: "no-store" });
    if (!res.ok) return;
    const items = await res.json();
    if (!Array.isArray(items)) return;
    const merged = [{ id: "none", name: "Sin fondo", url: "" }];
    items.forEach(item => {
      if (item?.url) {
        merged.push({
          id: item.id || item.name || item.url,
          name: item.name || "Fondo BLANK",
          url: item.url
        });
      }
    });
    state.backgrounds = merged;
  } catch (_) {
    state.backgrounds = [...CURATED_BACKGROUNDS];
  }
}

async function fetchChampionSkins(champName) {
  const champId = resolveChampId(champName);
  if (!champId) return [{ num: 0, name: "Clásica" }];
  if (state.skinCache[champId]) return state.skinCache[champId];

  try {
    const res = await fetch(`https://ddragon.leagueoflegends.com/cdn/${state.ddVersion}/data/es_MX/champion/${encodeURIComponent(champId)}.json`);
    if (!res.ok) throw new Error("dd_fail");
    const json = await res.json();
    const champData = json?.data?.[champId];
    const skins = Array.isArray(champData?.skins)
      ? champData.skins.map(s => ({
          num: Number(s.num) || 0,
          name: s.name === "default" ? `${champData.name} (Clásica)` : s.name
        }))
      : [{ num: 0, name: "Clásica" }];

    state.skinCache[champId] = skins;
    return skins;
  } catch (_) {
    const fallback = [{ num: 0, name: "Clásica" }];
    state.skinCache[champId] = fallback;
    return fallback;
  }
}

/* ==========================================================================
4. CARGA DE DATOS DESDE SUPABASE
   ========================================================================== */
async function loadOwnerExtras() {
  state.weeklyBounty = null;
  state.musicRequest = null;

  if (!client || !state.player || !isOwner(state.player)) return;

  const playerId = state.player.id;
  const weekKey = getCurrentUtcWeekKey();

  const [bountyRes, lootRes, cosmRes, musicRes, freshPlayerRes] = await Promise.all([
    client
      .from("player_bounties")
      .select("*, bounty_templates(*)")
      .eq("player_id", playerId)
      .eq("week_key", weekKey)
      .limit(1),
    client
      .from("player_loot")
      .select("*")
      .eq("player_id", playerId)
      .maybeSingle(),
    client
      .from("player_cosmetics")
      .select("*")
      .eq("player_id", playerId)
      .order("unlocked_at", { ascending: false }),
    client
      .from("music_requests")
      .select("*")
      .eq("player_id", playerId)
      .order("created_at", { ascending: false })
      .limit(1),
    client
      .from("players")
      .select("hextech_fragments, skin_fragments, reroll_tokens, equipped_title, equipped_frame")
      .eq("id", playerId)
      .maybeSingle()
  ]);

  if (!freshPlayerRes.error && freshPlayerRes.data) {
    Object.assign(state.player, freshPlayerRes.data);
  }

  if (!bountyRes.error) state.weeklyBounty = bountyRes.data?.[0] || null;

  if (!lootRes.error && lootRes.data) {
    state.loot = {
      hextech_fragments: Number(lootRes.data.hextech_fragments) || 0,
      skin_fragments: Number(lootRes.data.skin_fragments) || 0,
      reroll_tokens: Number(lootRes.data.reroll_tokens) || 0
    };
  } else {
    state.loot = {
      hextech_fragments: Number(state.player.hextech_fragments) || 0,
      skin_fragments: Number(state.player.skin_fragments) || 0,
      reroll_tokens: Number(state.player.reroll_tokens) || 0
    };
  }

  if (!cosmRes.error && Array.isArray(cosmRes.data)) {
    state.cosmetics = cosmRes.data;
  }

  if (!musicRes.error) {
    state.musicRequest = musicRes.data?.[0] || null;
  }
}

async function loadProfileData() {
  if (!client) {
    state.emptyReason = "offline";
    return;
  }

  try {
    const { data: sessionData } = await client.auth.getSession();
    state.session = sessionData?.session || null;

    const params = new URLSearchParams(window.location.search);
    const requestedId = params.get("player");

    let targetPlayer = null;
    if (requestedId) {
      const { data } = await client
        .from("players")
        .select("*")
        .eq("id", requestedId)
        .maybeSingle();
      targetPlayer = data || null;
    } else if (state.session?.user) {
      const { data } = await client
        .from("players")
        .select("*")
        .eq("user_id", state.session.user.id)
        .maybeSingle();
      targetPlayer = data || null;
      if (!targetPlayer) state.emptyReason = "not_linked";
    } else {
      state.emptyReason = "guest";
      return;
    }

    if (!targetPlayer) {
      state.player = null;
      if (!state.emptyReason) state.emptyReason = "not_found";
      return;
    }

    state.player = targetPlayer;
    const orderedPool = getOrderedPool(targetPlayer);
    state.selectedChamp = orderedPool[0] || targetPlayer.main_champion || null;

    const [rankingRes, questRes] = await Promise.all([
      client
        .from("players")
        .select("id, division, lol_rank, xp")
        .eq("active", true),
      client
        .from("quests")
        .select("*")
        .eq("player_id", targetPlayer.id)
        .eq("status", "ACTIVE")
        .limit(1)
    ]);

    const competitiveRows = (rankingRes?.data || [])
      .filter(r => String(r.division || "").trim().toUpperCase() !== "STAFF")
      .sort((a, b) => {
        const eloDiff = getLolRankScore(b.lol_rank) - getLolRankScore(a.lol_rank);
        if (eloDiff !== 0) return eloDiff;
        return (Number(b.xp) || 0) - (Number(a.xp) || 0);
      });

    state.rankTotal = competitiveRows.length;
    state.rankPos = isStaffPlayer(targetPlayer)
      ? 0
      : (competitiveRows.findIndex(r => String(r.id) === String(targetPlayer.id)) + 1);

    state.activeQuest = questRes?.data?.[0] || null;

    await loadOwnerExtras();
  } catch (err) {
    console.error("Profile load error:", err);
    state.player = null;
    state.emptyReason = "not_found";
  }
}

/* ==========================================================================
5. IDENTIDAD VISUAL (TEMAS, FONDOS, MARCOS) & MINIREPRODUCTOR (MARQUEE + VOL)
   ========================================================================== */
function applyVisualIdentity(player, preview = null) {
  const shell = document.getElementById("profileShell");
  const bgLayer = document.getElementById("profileBgLayer");
  const stage = document.getElementById("champStage");

  const theme = preview?.theme ?? player?.profile_theme ?? "editorial";
  const bgUrl = preview?.bgUrl !== undefined ? preview.bgUrl : (player?.profile_bg_url || "");
  const frame = String(player?.equipped_frame || "").trim().toLowerCase();

  if (shell) shell.setAttribute("data-theme", theme || "editorial");

  if (bgLayer) {
    if (bgUrl) {
      bgLayer.style.backgroundImage = `url("${bgUrl.replace(/"/g, '\\"')}")`;
      bgLayer.classList.add("has-bg");
    } else {
      bgLayer.style.backgroundImage = "";
      bgLayer.classList.remove("has-bg");
    }
  }

  if (stage) {
    if (frame) stage.setAttribute("data-frame", frame);
    else stage.removeAttribute("data-frame");
  }
}

function updateMusicMarquee() {
  const viewport = document.getElementById("musicTitleViewport");
  const titleEl = document.getElementById("musicTrackTitle");
  const track = document.getElementById("musicTitleTrack");
  if (!viewport || !titleEl || !track) return;

  requestAnimationFrame(() => {
    const overflows = titleEl.scrollWidth > viewport.clientWidth + 2;
    viewport.classList.toggle("is-overflowing", overflows);
    if (overflows) {
      const duration = Math.max(9, Math.round(titleEl.scrollWidth / 24));
      track.style.setProperty("--marquee-dur", `${duration}s`);
    }
  });
}

function applyStoredVolume() {
  const audio = document.getElementById("musicAudio");
  const slider = document.getElementById("musicVolumeSlider");
  const muteBtn = document.getElementById("musicMuteBtn");
  if (!audio || !slider || !muteBtn) return;

  const savedVol = Number(localStorage.getItem("membrana_music_vol"));
  const volPct = Number.isFinite(savedVol) && localStorage.getItem("membrana_music_vol") !== null
    ? Math.min(100, Math.max(0, savedVol))
    : 35;
  const muted = localStorage.getItem("membrana_music_muted") === "1" || volPct === 0;

  audio.volume = volPct / 100;
  audio.muted = muted;
  slider.value = String(muted ? 0 : volPct);
  muteBtn.classList.toggle("is-muted", muted);
}

function setupMusicPlayer(player) {
  const bar = document.getElementById("musicPlayerBar");
  const audio = document.getElementById("musicAudio");
  const titleEl = document.getElementById("musicTrackTitle");
  const cloneEl = document.getElementById("musicTrackTitleClone");
  const toggleBtn = document.getElementById("musicToggleBtn");

  if (!bar || !audio || !toggleBtn) return;

  const musicUrl = player?.profile_music_url;
  if (!musicUrl) {
    audio.pause();
    audio.removeAttribute("src");
    bar.classList.remove("is-visible", "is-playing");
    toggleBtn.textContent = "▶";
    return;
  }

  if (audio.getAttribute("data-loaded-src") !== musicUrl) {
    audio.pause();
    audio.src = musicUrl;
    audio.setAttribute("data-loaded-src", musicUrl);
    bar.classList.remove("is-playing");
    toggleBtn.textContent = "▶";
  }

  applyStoredVolume();

  const trackLabel = player.profile_music_title || "Tema de Perfil";
  titleEl.textContent = trackLabel;
  if (cloneEl) cloneEl.textContent = trackLabel;

  bar.classList.add("is-visible");
  updateMusicMarquee();
}

function bindMusicPlayerControls() {
  const bar = document.getElementById("musicPlayerBar");
  const audio = document.getElementById("musicAudio");
  const toggleBtn = document.getElementById("musicToggleBtn");
  const slider = document.getElementById("musicVolumeSlider");
  const muteBtn = document.getElementById("musicMuteBtn");
  if (!bar || !audio || !toggleBtn) return;

  applyStoredVolume();

  toggleBtn.addEventListener("click", async () => {
    if (!audio.src) return;
    if (audio.paused) {
      try {
        await audio.play();
        bar.classList.add("is-playing");
        toggleBtn.textContent = "❚❚";
        updateMusicMarquee();
      } catch (_) {
        bar.classList.remove("is-playing");
        toggleBtn.textContent = "▶";
      }
    } else {
      audio.pause();
      bar.classList.remove("is-playing");
      toggleBtn.textContent = "▶";
    }
  });

  if (slider && muteBtn) {
    slider.addEventListener("input", () => {
      const val = Math.min(100, Math.max(0, Number(slider.value) || 0));
      audio.volume = val / 100;
      const isMuted = val === 0;
      audio.muted = isMuted;
      muteBtn.classList.toggle("is-muted", isMuted);
      if (val > 0) localStorage.setItem("membrana_music_vol", String(val));
      localStorage.setItem("membrana_music_muted", isMuted ? "1" : "0");
    });

    muteBtn.addEventListener("click", () => {
      const willMute = !audio.muted;
      if (willMute) {
        audio.muted = true;
        slider.value = "0";
        muteBtn.classList.add("is-muted");
        localStorage.setItem("membrana_music_muted", "1");
      } else {
        const saved = Number(localStorage.getItem("membrana_music_vol")) || 35;
        const restore = saved > 0 ? saved : 35;
        audio.volume = restore / 100;
        audio.muted = false;
        slider.value = String(restore);
        muteBtn.classList.remove("is-muted");
        localStorage.setItem("membrana_music_vol", String(restore));
        localStorage.setItem("membrana_music_muted", "0");
      }
    });
  }

  window.addEventListener("resize", updateMusicMarquee);
}

/* ==========================================================================
6. RENDER PRINCIPAL DEL PERFIL (HÉROE + MÉTRICAS + HISTORIAL)
   ========================================================================== */
function renderHeroArtwork(champName, skinsMapOverride = null) {
  const p = state.player;
  const frame = document.getElementById("champFrame");
  const capName = document.getElementById("champCaptionName");
  const capRole = document.getElementById("champCaptionRole");
  const idxCur = document.getElementById("idxCurrent");
  const idxTot = document.getElementById("idxTotal");

  if (!p) {
    idxCur.textContent = "—";
    idxTot.textContent = "";
    capName.textContent = "MEMBRANA";
    capRole.textContent = "BLANK";
    frame.innerHTML = `<div class="champ-fallback">MEMBRANA // PROFILE</div>`;
    return;
  }

  if (isStaffPlayer(p)) {
    idxCur.textContent = "STF";
    idxTot.textContent = "";
  } else {
    idxCur.textContent = state.rankPos > 0 ? String(state.rankPos).padStart(2, "0") : "—";
    idxTot.textContent = state.rankTotal > 0 ? `/${state.rankTotal}` : "";
  }

  const targetChamp = champName || state.selectedChamp || "Diana";
  const champId = resolveChampId(targetChamp);
  const skinNum = getSavedSkinNum(p, targetChamp, skinsMapOverride);

  capName.textContent = targetChamp.toUpperCase();
  capRole.textContent = String(p.role || (isStaffPlayer(p) ? (p.staff_role || "STAFF") : "FLEX")).toUpperCase();

  if (!champId) {
    frame.innerHTML = `<div class="champ-fallback">${esc(targetChamp)}</div>`;
    return;
  }

  const splashUrl = getSkinSplashUrl(champId, skinNum);
  const fallbackUrl = getSkinSplashUrl(champId, 0);

  frame.innerHTML = `
    <img
      src="${esc(splashUrl)}"
      alt="${esc(targetChamp)}"
      class="champ-art"
      onerror="if(this.src!=='${esc(fallbackUrl)}'){this.src='${esc(fallbackUrl)}';}else{this.parentElement.innerHTML='<div class=champ-fallback>${esc(targetChamp)}</div>';}"
    />
  `;
}

function renderStars(count, rank) {
  let html = `<span class="star-tier" title="Rango ${esc(rank)}">`;
  for (let i = 1; i <= 5; i++) {
    html += i <= count ? "★" : `<span class="star-empty">★</span>`;
  }
  if (rank === "S") html += `<span class="s-class-badge">S-CLASS</span>`;
  html += `</span>`;
  return html;
}

function renderMatchHistory(player, logUrl) {
  const es = state.lang === "es";
  const raw = Array.isArray(player.recent_matches)
    ? player.recent_matches
    : (Array.isArray(player.match_history) ? player.match_history : []);

  const cards = [];
  for (let i = 0; i < 5; i++) {
    const m = raw[i];
    if (m) {
      const win = Boolean(m.win);
      const champ = m.champion || m.championName || "Unknown";
      const champId = resolveChampId(champ);
      const bg = champId ? getSkinSplashUrl(champId, 0) : "";
      const kda = `${m.kills ?? 0}/${m.deaths ?? 0}/${m.assists ?? 0}`;
      const csMin = m.cs_min ?? m.csPerMin ?? null;
      cards.push(`
        <a href="${esc(logUrl)}" target="_blank" rel="noopener noreferrer" class="match-card" title="${esc(champ)} · ${esc(kda)}">
          ${bg ? `<img src="${esc(bg)}" alt="" class="match-bg" loading="lazy" />` : ""}
          <div class="match-card-inner">
            <div class="match-top">
              <span class="match-wl ${win ? "win" : "loss"}">${win ? "W" : "L"}</span>
              <span style="font-size:9px; opacity:0.8;">↗</span>
            </div>
            <div>
              <div class="match-kda">${esc(kda)}</div>
              <div class="match-meta">${esc(champ)}${csMin !== null ? ` · ${esc(csMin)} CS/m` : ""}</div>
            </div>
          </div>
        </a>
      `);
    } else {
      cards.push(`
        <a href="${esc(logUrl)}" target="_blank" rel="noopener noreferrer" class="match-card match-tile-empty">
          <div class="match-card-inner">
            <div class="match-top">
              <span class="tile-num">0${i + 1}</span>
              <span style="font-size:9px;">↗</span>
            </div>
            <span class="tile-sub">${es ? "VER EN LOG" : "VIEW ON LOG"}</span>
          </div>
        </a>
      `);
    }
  }
  return cards.join("");
}

function renderProfile() {
  const es = state.lang === "es";
  const infoCol = document.getElementById("infoCol");
  const myBtn = document.getElementById("myProfileNavBtn");

  const dict = I18N[state.lang];
  document.querySelectorAll("[data-i18n]").forEach(el => {
    const k = el.getAttribute("data-i18n");
    if (dict[k]) el.textContent = dict[k];
  });

  if (myBtn) {
    myBtn.style.display = state.session?.user ? "inline-flex" : "none";
  }

  if (!state.player) {
    applyVisualIdentity(null);
    setupMusicPlayer(null);
    renderHeroArtwork(null);

    const msgMap = {
      guest: {
        title: es ? "INICIA SESIÓN CON DISCORD" : "SIGN IN WITH DISCORD",
        desc: es
          ? "Para abrir tu perfil personal inicia sesión desde el póster de Membrana o selecciona cualquier jugador desde el Leaderboard."
          : "Sign in from the Membrana poster to open your personal profile, or pick any player from the Leaderboard."
      },
      not_linked: {
        title: es ? "CUENTA SIN VINCULAR" : "ACCOUNT NOT LINKED",
        desc: es
          ? "Tu sesión de Discord está activa, pero todavía no vinculas tu Riot ID a una división de BLANK."
          : "Your Discord session is active, but you haven't linked your Riot ID to a BLANK division yet."
      },
      not_found: {
        title: es ? "PERFIL NO ENCONTRADO" : "PROFILE NOT FOUND",
        desc: es
          ? "No pudimos encontrar el perfil solicitado. Regresa al Leaderboard para seleccionar un jugador activo."
          : "We couldn't find the requested profile. Go back to the Leaderboard to pick an active player."
      }
    };
    const info = msgMap[state.emptyReason] || msgMap.not_found;
    infoCol.innerHTML = `
      <div class="empty-profile-box">
        <div class="three-dots"><span></span><span></span><span></span></div>
        <h1 class="empty-profile-title">${esc(info.title)}</h1>
        <p class="empty-profile-desc">${esc(info.desc)}</p>
        <div class="action-row">
          <a href="../#roster" class="pill-solid">${es ? "ABRIR LEADERBOARD" : "OPEN LEADERBOARD"}</a>
          <a href="../#discord" class="pill-outline pill-outline-btn">${es ? "ACCESO DISCORD" : "DISCORD ACCESS"}</a>
        </div>
      </div>
    `;
    return;
  }

  const p = state.player;
  const owner = isOwner(p);
  const staff = isStaffPlayer(p);
  const ceo = isCeoPlayer(p);
  const canUseBountyAndLoot = owner && (!staff || ceo);
  const prog = getRankProgress(p.xp, p.membrana_rank);
  const logUrl = buildLeagueOfGraphsUrl(p);
  const orderedPool = getOrderedPool(p);
  const activeChamp = state.selectedChamp || orderedPool[0] || "Diana";
  const activeChampId = resolveChampId(activeChamp);
  const eloGate = getEloGateNotice(p);

  // Vista compacta: hasta 4 campeones principales + botón para abrir la Tier List completa
  let previewChamps = orderedPool.slice(0, 4);
  if (orderedPool.includes(activeChamp) && !previewChamps.includes(activeChamp)) {
    previewChamps = [...orderedPool.slice(0, 3), activeChamp];
  }

  const poolBtnLabel = orderedPool.length > 0
    ? `${es ? "VER POOL" : "VIEW POOL"} (${orderedPool.length})`
    : (owner ? (es ? "+ ARMAR POOL" : "+ BUILD POOL") : (es ? "VER POOL (0)" : "VIEW POOL (0)"));

  const winrate = p.winrate ?? p.win_rate ?? null;
  const level = p.summoner_level ?? p.level ?? "—";
  const region = String(p.region || "LAN").toUpperCase();
  const streak = p.win_streak ?? p.streak ?? 0;

  const hasBountyDot = canUseBountyAndLoot && (!state.weeklyBounty || state.weeklyBounty.status === "COMPLETED");

  applyVisualIdentity(p);
  setupMusicPlayer(p);
  renderHeroArtwork(activeChamp);

  const rankBadgeText = staff
    ? `${String(p.staff_role || "STAFF").toUpperCase()} · BLANK`
    : `#${String(state.rankPos || 0).padStart(2, "0")} ${p.division || "BLANK"} · ${p.role || "FLEX"}`;

  infoCol.innerHTML = `
    <div class="identity-top">
      <div class="three-dots" aria-hidden="true"><span></span><span></span><span></span></div>
      <div class="rank-micro-row">
        <span>${esc(rankBadgeText)}</span>
        ${!staff ? renderStars(prog.stars, prog.rank) : ""}
        ${p.equipped_title ? `<span class="equipped-title-badge">${esc(p.equipped_title)}</span>` : ""}
      </div>

      <div class="player-name-stack">
        <h1 class="player-riot-name">${esc(p.riot_name)}</h1>
        <div class="player-tag-row">
          <span class="player-riot-tag">#${esc(p.riot_tag)}</span>
          ${p.discord_username ? `
            <span class="discord-pill">
              ${p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" class="discord-avatar" onerror="this.style.display='none'" />` : ""}
              <span>@${esc(p.discord_username)}</span>
            </span>
          ` : ""}
        </div>
      </div>
    </div>

    <div class="action-row">
      <a href="${esc(logUrl)}" target="_blank" rel="noopener noreferrer" class="pill-solid">
        ▶ LEAGUEOFGRAPHS
      </a>
      <span class="pill-outline">
        ${staff ? `★ ${esc(p.staff_role || "STAFF")}` : `✓ RANGO ${esc(prog.rank)} · ${Number(p.xp) || 0} XP`}
      </span>
      <button type="button" class="icon-square-btn" id="copyLinkBtn" title="${es ? "Copiar enlace de perfil" : "Copy profile link"}" aria-label="Copiar enlace">
        ⧉
      </button>
      ${canUseBountyAndLoot ? `
        <button type="button" class="pill-outline pill-outline-btn" id="openContractBtn">
          ${hasBountyDot ? `<span class="pill-alert-dot"></span>` : ""}
          <span>${es ? "CONTRATO" : "CONTRACT"}</span>
        </button>
        <button type="button" class="pill-outline pill-outline-btn" id="openLootBtn">
          ${es ? "BOTÍN" : "LOOT"}
        </button>
      ` : ""}
      ${owner ? `
        <button type="button" class="pill-outline pill-outline-btn" id="openCustomizeBtn">
          ✦ ${es ? "PERSONALIZAR" : "CUSTOMIZE"}
        </button>
      ` : ""}
      <span class="copy-status" id="copyStatus">${es ? "COPIADO" : "COPIED"}</span>
    </div>

    <div class="metrics-grid">
      <div class="metric-cell">
        <span class="metric-label">WINRATE</span>
        <span class="metric-value">${winrate !== null ? `${esc(winrate)}%` : "—"}</span>
        <span class="metric-sub">${esc(p.lol_rank || "UNRANKED")}</span>
      </div>

      <div class="metric-cell">
        <span class="metric-label">${es ? "NIVEL" : "LEVEL"}</span>
        <span class="metric-value">LV. ${esc(level)}</span>
        <span class="metric-sub">${esc(region)}</span>
      </div>

      <div class="metric-cell">
        <span class="metric-label">${es ? "CAMPEÓN" : "CHAMPION"}</span>
        <div class="champ-inline">
          ${activeChampId ? `<img src="${esc(getChampIconUrl(activeChampId))}" alt="" class="champ-mini-icon" onerror="this.style.display='none'" />` : ""}
          <span class="metric-value" style="font-size:17px;">${esc(activeChamp)}</span>
        </div>
        <div class="pool-chips">
          ${previewChamps.map(c => `
            <button type="button" class="pool-chip ${c === activeChamp ? "active" : ""}" data-pick-champ="${esc(c)}">${esc(c)}</button>
          `).join("")}
          <button type="button" class="pool-view-btn" id="openPoolTierBtn" data-open-pool>${esc(poolBtnLabel)}</button>
        </div>
      </div>

      <div class="metric-cell span-2">
        <span class="metric-label">${es ? "RANGO MEMBRANA" : "MEMBRANA RANK"}</span>
        <div class="membrana-rank-row">
          <div class="rank-box">${esc(staff ? "★" : prog.rank)}</div>
          <div class="xp-bar-wrap">
            <div style="display:flex; justify-content:space-between; font-size:10px; font-weight:700;">
              <span>${esc(staff ? `${p.staff_role || "STAFF"} · ACCESO TOTAL` : prog.text)}</span>
              <span>${staff ? "100%" : `${prog.pct}%`}</span>
            </div>
            <div class="xp-track"><div class="xp-fill" style="width:${staff ? 100 : prog.pct}%"></div></div>
            ${eloGate ? `<div class="elo-gate-sub">${esc(eloGate)}</div>` : ""}
          </div>
        </div>
      </div>

      <div class="metric-cell span-1-bottom">
        <span class="metric-label">${es ? "RACHA DE VICTORIAS" : "WIN STREAK"}</span>
        <span class="metric-value">${Number(streak) > 0 ? `${Number(streak)}W` : "—"}</span>
        <span class="metric-sub">${esc(p.division || "BLANK")}</span>
      </div>
    </div>

    ${state.activeQuest && !staff ? `
      <div class="quest-strip">
        <div class="quest-strip-top">
          <span class="metric-label">${es ? "MISIÓN ACTIVA" : "ACTIVE QUEST"} · ${state.activeQuest.current_progress}/${state.activeQuest.required_matches} ${es ? "PARTIDAS" : "MATCHES"}</span>
          <span class="quest-xp-tag">+${Number(state.activeQuest.xp_reward) || 0} XP</span>
        </div>
        <div class="quest-strip-title">${esc(state.activeQuest.title)}</div>
        <div class="xp-track">
          <div class="xp-fill" style="width:${Math.min(100, Math.round((state.activeQuest.current_progress / Math.max(1, state.activeQuest.required_matches)) * 100))}%"></div>
        </div>
      </div>
    ` : ""}

    <div class="history-section">
      <div class="history-header-row">
        <a href="${esc(logUrl)}" target="_blank" rel="noopener noreferrer" class="gallery-pill">
          ${es ? "HISTORIAL · 5 PARTIDAS ▾" : "HISTORY · 5 MATCHES ▾"}
        </a>
        <span class="history-hint">${es ? "Haz clic para abrir el historial completo en LeagueOfGraphs" : "Click to open full match history on LeagueOfGraphs"}</span>
      </div>
      <div class="history-grid">
        ${renderMatchHistory(p, logUrl)}
      </div>
    </div>
  `;

  bindProfileActions();
}

function bindProfileActions() {
  const copyBtn = document.getElementById("copyLinkBtn");
  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      const shareUrl = `${window.location.origin}${window.location.pathname}?player=${encodeURIComponent(state.player.id)}`;
      try { await navigator.clipboard.writeText(shareUrl); } catch (_) {}
      const st = document.getElementById("copyStatus");
      if (st) {
        st.classList.add("show");
        setTimeout(() => st.classList.remove("show"), 1800);
      }
    });
  }

  document.querySelectorAll("[data-pick-champ]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.selectedChamp = btn.getAttribute("data-pick-champ");
      renderProfile();
    });
  });

  document.getElementById("openPoolTierBtn")?.addEventListener("click", () => openPoolTierModal(false));
  document.getElementById("openContractBtn")?.addEventListener("click", openSystemQuestModal);
  document.getElementById("openLootBtn")?.addEventListener("click", openLootRoomModal);
  document.getElementById("openCustomizeBtn")?.addEventListener("click", openCustomizeModal);
}

/* ==========================================================================
7. OVERLAY 1: TARJETA HOLOGRÁFICA DE CONTRATO SEMANAL
   ========================================================================== */
function openSystemQuestModal() {
  const ov = document.getElementById("sysQuestOverlay");
  const ct = document.getElementById("sysQuestContent");
  const p = state.player;
  if (!ov || !ct || !p) return;

  const b = state.weeklyBounty;
  const rank = String(b?.rank_tier || p.membrana_rank || "E").toUpperCase();
  ov.setAttribute("data-rank", rank);

  if (!b) {
    ct.innerHTML = `
      <div class="sys-quest-tag">[Contrato Semanal Disponible · <strong>Rango ${esc(rank)}</strong>]</div>
      <div class="sys-section-label">MISIÓN DEL SISTEMA</div>
      <p class="sys-desc">Genera tu contrato semanal exclusivo para desbloquear una Caja Misteriosa de Rango ${esc(rank)}.</p>
      <div class="sys-feedback" id="sysFeedback"></div>
      <div class="sys-actions">
        <button type="button" class="sys-btn-primary" id="acceptBountyBtn">ACEPTAR CONTRATO</button>
        <button type="button" class="sys-btn-ghost" onclick="closeSystemQuestModal()">[ CERRAR ]</button>
      </div>
    `;
    document.getElementById("acceptBountyBtn")?.addEventListener("click", async (e) => {
      e.target.disabled = true;
      const { data, error } = await client.rpc("claim_weekly_bounty", { p_player_id: p.id });
      if (error || data?.ok === false) {
        const fb = document.getElementById("sysFeedback");
        if (fb) fb.textContent = data?.error || error?.message || "No se pudo generar el contrato.";
        e.target.disabled = false;
        return;
      }
      await loadOwnerExtras();
      openSystemQuestModal();
      renderProfile();
    });
  } else {
    const tpl = b.bounty_templates || {};
    const prog = Number(b.progress) || 0;
    const target = Math.max(1, Number(b.effective_target) || 1);
    const pct = Math.min(100, Math.round((prog / target) * 100));
    const isCompleted = b.status === "COMPLETED";
    const isClaimed = b.status === "CLAIMED";

    ct.innerHTML = `
      <div class="sys-quest-tag">[Contrato Rango ${esc(rank)}: <strong>${esc(tpl.title || "Objetivo Semanal")}</strong>]</div>
      <div class="sys-section-label">OBJETIVO</div>
      <p class="sys-desc">${esc(tpl.description || "Completa tu meta semanal en SoloQ para reclamar tu caja.")}</p>
      <div class="sys-progress-wrap">
        <div class="sys-progress-count">${prog} / ${target}</div>
        <div class="sys-progress-track"><div class="sys-progress-fill" style="width:${pct}%"></div></div>
      </div>
      <div class="sys-divider"></div>
      <div class="sys-section-label">RECOMPENSA</div>
      <div class="sys-reward-box">
        <div class="sys-reward-name">${isClaimed ? esc(b.won_reward_snapshot?.reward_name || "Caja Abierta") : `Caja Misteriosa — Rango ${esc(rank)}`}</div>
        <div class="sys-reward-sub">${isClaimed ? "Recompensa registrada en tu Sala de Botín." : (isCompleted ? "¡Objetivo completo! Lista para abrir." : "Recompensa oculta hasta completar el objetivo.")}</div>
      </div>
      <div class="sys-feedback" id="sysFeedback"></div>
      <div class="sys-actions">
        ${isCompleted ? `<button type="button" class="sys-btn-primary" id="claimBountyBtn">ABRIR CAJA MISTERIOSA</button>` : ""}
        ${b.status === "ACTIVE" && state.loot.reroll_tokens > 0 ? `<button type="button" class="sys-btn-primary" id="rerollBountyBtn">USAR REROLL (${state.loot.reroll_tokens})</button>` : ""}
        <button type="button" class="sys-btn-ghost" onclick="closeSystemQuestModal()">[ CERRAR ]</button>
      </div>
    `;

    document.getElementById("claimBountyBtn")?.addEventListener("click", async (e) => {
      e.target.disabled = true;
      const card = document.getElementById("sysQuestCard");
      card.classList.remove("is-revealing");
      void card.offsetWidth;
      card.classList.add("is-revealing");

      const { data, error } = await client.rpc("open_bounty_box", {
        p_bounty_id: b.id,
        p_player_id: p.id
      });
      if (error || data?.ok === false) {
        const fb = document.getElementById("sysFeedback");
        if (fb) fb.textContent = data?.error || error?.message || "No se pudo abrir la caja.";
        e.target.disabled = false;
        return;
      }
      await loadOwnerExtras();
      openSystemQuestModal();
      renderProfile();
    });

    document.getElementById("rerollBountyBtn")?.addEventListener("click", async (e) => {
      e.target.disabled = true;
      const { data, error } = await client.rpc("reroll_weekly_bounty", { p_player_id: p.id });
      if (error || data?.ok === false) {
        const fb = document.getElementById("sysFeedback");
        if (fb) fb.textContent = data?.error || error?.message || "No se pudo cambiar el contrato.";
        e.target.disabled = false;
        return;
      }
      await loadOwnerExtras();
      openSystemQuestModal();
    });
  }

  ov.classList.add("is-open");
}

function closeSystemQuestModal() {
  document.getElementById("sysQuestOverlay")?.classList.remove("is-open");
}
window.closeSystemQuestModal = closeSystemQuestModal;

/* ==========================================================================
8. OVERLAY 2: SALA DE BOTÍN
   ========================================================================== */
function openLootRoomModal() {
  const ov = document.getElementById("lootRoomOverlay");
  if (!ov || !state.player) return;

  const h = state.loot.hextech_fragments;
  const s = state.loot.skin_fragments;

  document.getElementById("lootRerollBadge").textContent = `REROLLS: ${state.loot.reroll_tokens}`;
  document.getElementById("lootHextechCount").textContent = `${h} / 3`;
  document.getElementById("lootHextechBar").style.width = `${Math.min(100, Math.round((h / 3) * 100))}%`;
  document.getElementById("redeemHextechBtn").disabled = h < 3;

  document.getElementById("lootSkinCount").textContent = `${s} / 3`;
  document.getElementById("lootSkinBar").style.width = `${Math.min(100, Math.round((s / 3) * 100))}%`;
  document.getElementById("redeemSkinBtn").disabled = s < 3;

  const es = state.lang === "es";
  const listEl = document.getElementById("lootCosmeticsList");
  if (state.cosmetics.length) {
    const eqFrame = String(state.player.equipped_frame || "").trim().toLowerCase();
    const eqTitleUpper = String(state.player.equipped_title || "").trim().toUpperCase();
    const eqTitleLower = eqTitleUpper.toLowerCase();

    const sortedCosmetics = [...state.cosmetics].sort((a, b) => {
      const aFrame = String(a.cosmetic_type || "").toUpperCase() === "FRAME" ? 0 : 1;
      const bFrame = String(b.cosmetic_type || "").toUpperCase() === "FRAME" ? 0 : 1;
      return aFrame - bFrame;
    });

    listEl.innerHTML = sortedCosmetics.map(c => {
      const key = String(c.cosmetic_key || c.cosmetic_code || c.code || c.name || "").trim();
      const label = String(c.cosmetic_label || c.label || c.name || key || "Cosmético").trim();
      const rawType = String(c.cosmetic_type || "").trim().toUpperCase();
      const isFrame = rawType === "FRAME" || (!rawType && /frame|marco/.test(key.toLowerCase()));
      const keyLower = key.toLowerCase();
      const labelUpper = label.toUpperCase();

      const equipped = isFrame
        ? Boolean(keyLower) && keyLower === eqFrame
        : Boolean(labelUpper || keyLower) && (labelUpper === eqTitleUpper || keyLower === eqTitleLower);

      const typeTag = isFrame ? (es ? "MARCO" : "FRAME") : (es ? "TÍTULO" : "TITLE");
      const swatchHtml = isFrame
        ? `<span class="cosmetic-swatch" data-frame-swatch="${esc(keyLower)}" aria-hidden="true"></span>`
        : "";

      return `
        <button
          type="button"
          class="cosmetic-chip ${equipped ? "equipped" : ""}"
          data-cosmetic-id="${esc(c.id)}"
          title="${esc(equipped ? (es ? "Clic para quitar" : "Click to unequip") : (es ? "Clic para equipar" : "Click to equip"))}"
        >
          ${swatchHtml}
          <span class="cosmetic-type-tag">${typeTag}</span>
          <span>${esc(label)}</span>
          ${equipped ? `<span class="cosmetic-chip-state">✓</span>` : ""}
        </button>
      `;
    }).join("");

    listEl.querySelectorAll("[data-cosmetic-id]").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (!client || !state.player) return;
        const cosmeticId = btn.getAttribute("data-cosmetic-id");
        const statusMsg = document.getElementById("lootStatusMsg");
        listEl.querySelectorAll("button").forEach(b => (b.disabled = true));
        statusMsg.textContent = es ? "Actualizando cosmético..." : "Updating cosmetic...";

        const { data, error } = await client.rpc("equip_player_cosmetic", {
          p_player_id: state.player.id,
          p_cosmetic_id: cosmeticId
        });

        if (error || !data?.ok) {
          listEl.querySelectorAll("button").forEach(b => (b.disabled = false));
          statusMsg.textContent = data?.error || error?.message || (es ? "No se pudo equipar el cosmético." : "Could not equip cosmetic.");
          return;
        }

        const isFrameResp = String(data.cosmetic_type || "").toUpperCase() === "FRAME";
        if (isFrameResp) {
          state.player.equipped_frame = data.equipped ? String(data.cosmetic_key || "").toLowerCase() : null;
        } else {
          state.player.equipped_title = data.equipped ? (data.cosmetic_label || data.cosmetic_key || null) : null;
        }

        renderProfile();
        openLootRoomModal();
        const verb = data.equipped
          ? (es ? "equipado" : "equipped")
          : (es ? "desequipado" : "unequipped");
        document.getElementById("lootStatusMsg").textContent = `✓ ${data.cosmetic_label || (es ? "Cosmético" : "Cosmetic")} ${verb}.`;
      });
    });
  } else {
    listEl.innerHTML = `<span class="metric-sub">${es ? "Sin cosméticos desbloqueados aún." : "No cosmetics unlocked yet."}</span>`;
  }

  document.getElementById("lootStatusMsg").textContent = "";
  ov.classList.add("is-open");
}

function closeLootRoomModal() {
  document.getElementById("lootRoomOverlay")?.classList.remove("is-open");
}

/* ==========================================================================
9. OVERLAY 3: PERSONALIZAR PERFIL (TEMAS DE ELO, SKINS, FONDOS Y MÚSICA)
   ========================================================================== */
async function openCustomizeModal() {
  const ov = document.getElementById("customizeOverlay");
  const p = state.player;
  if (!ov || !p || !isOwner(p)) return;

  const orderedPool = getOrderedPool(p);
  const pool = orderedPool.length ? orderedPool : [state.selectedChamp || "Diana"];
  const savedSkins = p.champion_skins && typeof p.champion_skins === "object" ? { ...p.champion_skins } : {};

  state.draft = {
    theme: p.profile_theme || "editorial",
    bgUrl: p.profile_bg_url || "",
    championSkins: savedSkins,
    activeSkinChamp: state.selectedChamp && pool.includes(state.selectedChamp) ? state.selectedChamp : pool[0]
  };

  document.getElementById("customEloBadge").textContent = isStaffPlayer(p)
    ? "ACCESO STAFF // TODOS LOS TEMAS"
    : `ELO: ${p.lol_rank || "UNRANKED"}`;

  document.getElementById("customizeStatusMsg").textContent = "";
  renderThemeGrid();
  renderBgGrid();
  renderMusicStatus();

  const champSelect = document.getElementById("skinChampSelect");
  champSelect.innerHTML = pool.map(c => `
    <option value="${esc(c)}" ${c === state.draft.activeSkinChamp ? "selected" : ""}>${esc(c)}</option>
  `).join("");

  ov.classList.add("is-open");
  await renderSkinGrid(state.draft.activeSkinChamp);
}

function closeCustomizeModal(revertPreview = true) {
  document.getElementById("customizeOverlay")?.classList.remove("is-open");
  if (revertPreview && state.player) {
    applyVisualIdentity(state.player);
    renderHeroArtwork(state.selectedChamp);
  }
}

function renderThemeGrid() {
  const grid = document.getElementById("themeGrid");
  if (!grid || !state.player) return;

  const userLevel = getEloUnlockLevel(state.player);

  grid.innerHTML = ELO_THEMES.map(t => {
    const unlocked = userLevel >= t.minLevel;
    const active = state.draft.theme === t.id;
    return `
      <button
        type="button"
        class="theme-card ${active ? "active" : ""} ${!unlocked ? "locked" : ""}"
        data-select-theme="${esc(t.id)}"
        ${!unlocked ? "disabled" : ""}
      >
        <div class="theme-card-top">
          <span class="theme-name">${esc(t.name)}</span>
          <span class="theme-swatch" aria-hidden="true">
            ${t.colors.map(c => `<span style="background:${c}"></span>`).join("")}
          </span>
        </div>
        <span class="theme-req">${unlocked ? (active ? "✓ EQUIPADO" : t.reqLabel) : `🔒 ${t.reqLabel}`}</span>
      </button>
    `;
  }).join("");

  grid.querySelectorAll("[data-select-theme]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.draft.theme = btn.getAttribute("data-select-theme");
      applyVisualIdentity(state.player, { theme: state.draft.theme, bgUrl: state.draft.bgUrl });
      renderThemeGrid();
    });
  });
}

async function renderSkinGrid(champName) {
  const grid = document.getElementById("skinGrid");
  if (!grid) return;

  grid.innerHTML = `<span class="metric-sub" style="grid-column:1/-1;">Cargando skins oficiales de ${esc(champName)}...</span>`;

  const champId = resolveChampId(champName);
  const skins = await fetchChampionSkins(champName);
  const currentNum = getSavedSkinNum(state.player, champName, state.draft.championSkins);

  grid.innerHTML = skins.map(s => {
    const active = Number(s.num) === Number(currentNum);
    const thumb = getSkinSplashUrl(champId, s.num);
    return `
      <button type="button" class="skin-card ${active ? "active" : ""}" data-select-skin="${s.num}">
        <img src="${esc(thumb)}" alt="${esc(s.name)}" class="skin-thumb" loading="lazy" />
        <span class="skin-name" title="${esc(s.name)}">${active ? "✓ " : ""}${esc(s.name)}</span>
      </button>
    `;
  }).join("");

  grid.querySelectorAll("[data-select-skin]").forEach(btn => {
    btn.addEventListener("click", () => {
      const num = Number(btn.getAttribute("data-select-skin")) || 0;
      state.draft.championSkins[champId] = num;
      state.selectedChamp = champName;
      renderHeroArtwork(champName, state.draft.championSkins);
      renderSkinGrid(champName);
    });
  });
}

function renderBgGrid() {
  const grid = document.getElementById("bgGrid");
  if (!grid) return;

  grid.innerHTML = state.backgrounds.map(bg => {
    const active = (state.draft.bgUrl || "") === (bg.url || "");
    return `
      <button type="button" class="bg-card ${active ? "active" : ""}" data-select-bg="${esc(bg.url)}">
        ${bg.url
          ? `<img src="${esc(bg.url)}" alt="${esc(bg.name)}" class="bg-thumb" loading="lazy" />`
          : `<div class="bg-thumb">DEFAULT</div>`}
        <span class="bg-name">${active ? "✓ " : ""}${esc(bg.name)}</span>
      </button>
    `;
  }).join("");

  grid.querySelectorAll("[data-select-bg]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.draft.bgUrl = btn.getAttribute("data-select-bg") || "";
      applyVisualIdentity(state.player, { theme: state.draft.theme, bgUrl: state.draft.bgUrl });
      renderBgGrid();
    });
  });
}

function renderMusicStatus() {
  const box = document.getElementById("musicStatusBox");
  if (!box || !state.player) return;

  const req = state.musicRequest;
  box.className = "music-status-box";

  if (req && req.status === "PROCESSING") {
    box.classList.add("processing");
    box.innerHTML = `
      <span><strong>PROCESANDO //</strong> El sistema está verificando si el contenido es permitido...</span>
      <span>${esc(req.requested_title || "En revisión")}</span>
    `;
    return;
  }

  if (state.player.profile_music_url) {
    box.classList.add("approved");
    box.innerHTML = `
      <span><strong>ACTIVA //</strong> ${esc(state.player.profile_music_title || "Tema de Perfil")}</span>
      <span>Puedes enviar un nuevo enlace para reemplazarla.</span>
    `;
    return;
  }

  if (req && req.status === "REJECTED") {
    box.innerHTML = `
      <span><strong>NO PERMITIDA //</strong> Tu solicitud anterior no pasó la verificación. Prueba con otra canción.</span>
    `;
    return;
  }

  box.innerHTML = `<span>Sin canción configurada. Pega un enlace de YouTube para solicitar tu tema de perfil.</span>`;
}

/* ==========================================================================
10. OVERLAY 4: CHAMPION POOL // TIER LIST (VISITANTES Y EDICIÓN DEL DUEÑO)
   ========================================================================== */
function openPoolTierModal(startEditing = false) {
  const ov = document.getElementById("poolTierOverlay");
  const p = state.player;
  if (!ov || !p) return;

  const owner = isOwner(p);
  const tiers = buildPlayerTierMap(p);
  const totalCount = flattenTierMap(tiers).length;

  state.poolModal = {
    editing: Boolean(owner && (startEditing || totalCount === 0)),
    tiers,
    search: ""
  };

  const searchInput = document.getElementById("champSearchInput");
  if (searchInput) searchInput.value = "";

  document.getElementById("poolStatusMsg").textContent = "";
  renderPoolTierModal();
  ov.classList.add("is-open");
}

function closePoolTierModal() {
  document.getElementById("poolTierOverlay")?.classList.remove("is-open");
}

function findChampTier(tiers, champName) {
  const targetKey = normalizeChampKey(resolveChampId(champName) || champName);
  for (const t of POOL_TIERS) {
    if ((tiers[t.key] || []).some(c => normalizeChampKey(resolveChampId(c) || c) === targetKey)) {
      return t.key;
    }
  }
  return null;
}

function moveOrAddChampInDraft(champName, targetTier) {
  const targetKey = normalizeChampKey(resolveChampId(champName) || champName);
  for (const t of POOL_TIERS) {
    state.poolModal.tiers[t.key] = (state.poolModal.tiers[t.key] || []).filter(
      c => normalizeChampKey(resolveChampId(c) || c) !== targetKey
    );
  }
  state.poolModal.tiers[targetTier].push(champName);
}

function removeChampFromDraft(champName) {
  const targetKey = normalizeChampKey(resolveChampId(champName) || champName);
  for (const t of POOL_TIERS) {
    state.poolModal.tiers[t.key] = (state.poolModal.tiers[t.key] || []).filter(
      c => normalizeChampKey(resolveChampId(c) || c) !== targetKey
    );
  }
}

function renderPoolTierModal() {
  const p = state.player;
  if (!p) return;

  const es = state.lang === "es";
  const owner = isOwner(p);
  const editing = Boolean(owner && state.poolModal.editing);
  const tiers = state.poolModal.tiers;
  const totalCount = flattenTierMap(tiers).length;

  const subEl = document.getElementById("poolModalSub");
  const editToggleBtn = document.getElementById("poolEditToggleBtn");
  const rowsEl = document.getElementById("poolTierRows");
  const editorPanel = document.getElementById("poolEditorPanel");
  const footerActions = document.getElementById("poolFooterActions");
  const statusEl = document.getElementById("poolStatusMsg");

  subEl.textContent = `${p.riot_name}#${p.riot_tag} // ${totalCount} ${es ? "CAMPEONES" : "CHAMPIONS"}`;

  if (owner) {
    editToggleBtn.style.display = "inline-flex";
    editToggleBtn.textContent = editing
      ? (es ? "✕ CANCELAR EDICIÓN" : "✕ CANCEL EDIT")
      : (es ? "✎ EDITAR POOL" : "✎ EDIT POOL");
  } else {
    editToggleBtn.style.display = "none";
  }

  rowsEl.innerHTML = POOL_TIERS.map(t => {
    const champs = tiers[t.key] || [];
    const tag = es ? t.tagEs : t.tagEn;

    const cardsHtml = champs.length
      ? champs.map(name => {
          const champId = resolveChampId(name);
          const icon = champId ? getChampIconUrl(champId) : "";
          const isSelected = state.selectedChamp && normalizeChampKey(state.selectedChamp) === normalizeChampKey(name);

          if (editing) {
            return `
              <div class="tier-champ-card">
                ${icon ? `<img src="${esc(icon)}" alt="${esc(name)}" class="tier-champ-icon" loading="lazy" />` : ""}
                <div class="tier-champ-info">
                  <span class="tier-champ-name">${esc(name)}</span>
                  <div class="tier-champ-controls">
                    ${POOL_TIERS.map(dest => `
                      <button
                        type="button"
                        class="tier-mini-btn ${dest.key === t.key ? "current" : ""}"
                        data-move-champ="${esc(name)}"
                        data-move-to="${dest.key}"
                        title="Mover a ${dest.key}"
                      >${dest.key}</button>
                    `).join("")}
                    <button type="button" class="tier-remove-btn" data-remove-champ="${esc(name)}" title="${es ? "Quitar" : "Remove"}">✕</button>
                  </div>
                </div>
              </div>
            `;
          }

          return `
            <button
              type="button"
              class="tier-champ-card is-clickable ${isSelected ? "is-selected" : ""}"
              data-tier-preview-champ="${esc(name)}"
              title="${es ? "Ver skin en el perfil" : "Preview skin on profile"}"
            >
              ${icon ? `<img src="${esc(icon)}" alt="${esc(name)}" class="tier-champ-icon" loading="lazy" />` : ""}
              <div class="tier-champ-info">
                <span class="tier-champ-name">${esc(name)}</span>
              </div>
            </button>
          `;
        }).join("")
      : `<span class="tier-empty-hint">${es ? "Sin campeones en este tier" : "No champions in this tier"}</span>`;

    return `
      <div class="tier-row">
        <div class="tier-badge" data-tier="${t.key}">
          <span class="tier-letter">${t.key}</span>
          <span class="tier-tag">${esc(tag)}</span>
        </div>
        <div class="tier-champs">${cardsHtml}</div>
      </div>
    `;
  }).join("");

  editorPanel.style.display = editing ? "flex" : "none";

  if (editing) {
    renderChampSearchResults();
    footerActions.innerHTML = `
      <button type="button" class="pill-solid" id="savePoolTierBtn">
        ${es ? "GUARDAR TIER LIST" : "SAVE TIER LIST"}
      </button>
    `;
    document.getElementById("savePoolTierBtn")?.addEventListener("click", savePoolTierChanges);
  } else {
    footerActions.innerHTML = "";
    if (!statusEl.textContent) {
      statusEl.textContent = es
        ? "Haz clic en cualquier campeón para ver su splash art equipado."
        : "Click any champion to preview their equipped splash art.";
    }
  }

  // Bind eventos de tarjetas
  if (editing) {
    rowsEl.querySelectorAll("[data-move-champ]").forEach(btn => {
      btn.addEventListener("click", () => {
        const champ = btn.getAttribute("data-move-champ");
        const dest = btn.getAttribute("data-move-to");
        moveOrAddChampInDraft(champ, dest);
        document.getElementById("poolStatusMsg").textContent = "";
        renderPoolTierModal();
      });
    });

    rowsEl.querySelectorAll("[data-remove-champ]").forEach(btn => {
      btn.addEventListener("click", () => {
        removeChampFromDraft(btn.getAttribute("data-remove-champ"));
        document.getElementById("poolStatusMsg").textContent = "";
        renderPoolTierModal();
      });
    });
  } else {
    rowsEl.querySelectorAll("[data-tier-preview-champ]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.selectedChamp = btn.getAttribute("data-tier-preview-champ");
        renderProfile();
        closePoolTierModal();
      });
    });
  }
}

function renderChampSearchResults() {
  const grid = document.getElementById("champSearchResults");
  if (!grid) return;

  const es = state.lang === "es";
  const q = normalizeChampKey(state.poolModal.search);
  const all = state.ddChampList;

  if (!all.length) {
    grid.innerHTML = `<span class="metric-sub" style="grid-column:1/-1;">${es ? "Cargando catálogo de campeones..." : "Loading champion catalog..."}</span>`;
    return;
  }

  const filtered = q
    ? all.filter(c => normalizeChampKey(c.name).includes(q) || normalizeChampKey(c.id).includes(q)).slice(0, 40)
    : all.slice(0, 30);

  if (!filtered.length) {
    grid.innerHTML = `<span class="metric-sub" style="grid-column:1/-1;">${es ? "No se encontraron campeones." : "No champions found."}</span>`;
    return;
  }

  grid.innerHTML = filtered.map(c => {
    const existingTier = findChampTier(state.poolModal.tiers, c.name);
    return `
      <button
        type="button"
        class="champ-pick-item ${existingTier ? "in-pool" : ""}"
        data-add-champ="${esc(c.name)}"
        title="${esc(c.name)}"
      >
        <img src="${esc(getChampIconUrl(c.id))}" alt="${esc(c.name)}" class="champ-pick-icon" loading="lazy" />
        <div class="champ-pick-meta">
          <span class="champ-pick-name">${esc(c.name)}</span>
          <span class="champ-pick-badge">${existingTier ? `TIER ${existingTier}` : "+ AGREGAR"}</span>
        </div>
      </button>
    `;
  }).join("");

  grid.querySelectorAll("[data-add-champ]").forEach(btn => {
    btn.addEventListener("click", () => {
      const champName = btn.getAttribute("data-add-champ");
      const targetTier = document.getElementById("champTargetTierSelect")?.value || "S";
      moveOrAddChampInDraft(champName, targetTier);
      document.getElementById("poolStatusMsg").textContent = "";
      renderPoolTierModal();
    });
  });
}

async function savePoolTierChanges(e) {
  if (!client || !state.player) return;
  const btn = e.currentTarget;
  const statusEl = document.getElementById("poolStatusMsg");
  const tiers = state.poolModal.tiers;
  const flatPool = flattenTierMap(tiers);

  btn.disabled = true;
  statusEl.textContent = "Guardando Champion Pool...";

  const { data, error } = await client.rpc("update_my_champion_pool", {
    p_player_id: String(state.player.id),
    p_champion_tiers: tiers,
    p_champion_pool: flatPool
  });

  btn.disabled = false;
  if (error || !data?.ok) {
    statusEl.textContent = data?.error || error?.message || "No se pudo guardar el Champion Pool.";
    return;
  }

  state.player.champion_tiers = {
    S: [...tiers.S],
    A: [...tiers.A],
    B: [...tiers.B],
    C: [...tiers.C]
  };
  state.player.champion_pool = flatPool;

  if (flatPool.length && !flatPool.includes(state.selectedChamp)) {
    state.selectedChamp = flatPool[0];
  }

  state.poolModal.editing = false;
  statusEl.textContent = "✓ Champion Pool guardado correctamente.";
  renderProfile();
  renderPoolTierModal();
}

/* ==========================================================================
11. CONTROLES ESTÁTICOS DE MODALES Y ATALHOS
   ========================================================================== */
function bindStaticModalControls() {
  // Cierre de overlays
  document.getElementById("closeLootBtn")?.addEventListener("click", closeLootRoomModal);
  document.getElementById("lootRoomOverlay")?.addEventListener("click", (e) => {
    if (e.target.id === "lootRoomOverlay") closeLootRoomModal();
  });

  document.getElementById("sysQuestOverlay")?.addEventListener("click", (e) => {
    if (e.target.id === "sysQuestOverlay") closeSystemQuestModal();
  });

  document.getElementById("closeCustomizeBtn")?.addEventListener("click", () => closeCustomizeModal(true));
  document.getElementById("customizeOverlay")?.addEventListener("click", (e) => {
    if (e.target.id === "customizeOverlay") closeCustomizeModal(true);
  });

  document.getElementById("closePoolBtn")?.addEventListener("click", closePoolTierModal);
  document.getElementById("poolTierOverlay")?.addEventListener("click", (e) => {
    if (e.target.id === "poolTierOverlay") closePoolTierModal();
  });

  // Alternar edición dentro de la Tier List
  document.getElementById("poolEditToggleBtn")?.addEventListener("click", () => {
    if (!state.player || !isOwner(state.player)) return;
    if (state.poolModal.editing) {
      state.poolModal.tiers = buildPlayerTierMap(state.player);
      state.poolModal.editing = false;
    } else {
      state.poolModal.editing = true;
    }
    document.getElementById("poolStatusMsg").textContent = "";
    renderPoolTierModal();
  });

  // Buscador de campeones en vivo
  document.getElementById("champSearchInput")?.addEventListener("input", (e) => {
    state.poolModal.search = e.target.value;
    renderChampSearchResults();
  });

  // Cambio de campeón en selector de skins
  document.getElementById("skinChampSelect")?.addEventListener("change", (e) => {
    state.draft.activeSkinChamp = e.target.value;
    renderSkinGrid(state.draft.activeSkinChamp);
  });

  // Guardar personalización (Tema + Fondo + Skins)
  document.getElementById("saveCustomizationBtn")?.addEventListener("click", async (e) => {
    if (!client || !state.player) return;
    const btn = e.currentTarget;
    const statusEl = document.getElementById("customizeStatusMsg");
    btn.disabled = true;
    statusEl.textContent = "Guardando cambios...";

    const { data, error } = await client.rpc("update_my_profile_customization", {
      p_player_id: String(state.player.id),
      p_theme: state.draft.theme,
      p_bg_url: state.draft.bgUrl,
      p_champion_skins: state.draft.championSkins
    });

    btn.disabled = false;
    if (error || !data?.ok) {
      statusEl.textContent = data?.error || error?.message || "No se pudo guardar la personalización.";
      return;
    }

    state.player.profile_theme = state.draft.theme;
    state.player.profile_bg_url = state.draft.bgUrl || null;
    state.player.champion_skins = { ...state.draft.championSkins };

    statusEl.textContent = "✓ Personalización guardada.";
    renderProfile();
    setTimeout(() => closeCustomizeModal(false), 650);
  });

  // Solicitar música de perfil (YouTube -> PROCESSING)
  document.getElementById("requestMusicBtn")?.addEventListener("click", async (e) => {
    if (!client || !state.player) return;
    const urlInput = document.getElementById("musicYoutubeInput");
    const titleInput = document.getElementById("musicTitleInput");
    const statusEl = document.getElementById("customizeStatusMsg");
    const ytUrl = urlInput.value.trim();
    const title = titleInput.value.trim();

    if (!isValidYoutubeUrl(ytUrl)) {
      statusEl.textContent = "Ingresa un enlace válido de YouTube (youtube.com o youtu.be).";
      return;
    }

    const btn = e.currentTarget;
    btn.disabled = true;
    statusEl.textContent = "Enviando al sistema de verificación...";

    const { data, error } = await client.rpc("request_profile_music", {
      p_player_id: String(state.player.id),
      p_youtube_url: ytUrl,
      p_title: title || null
    });

    btn.disabled = false;
    if (error || !data?.ok) {
      statusEl.textContent = data?.error || error?.message || "No se pudo registrar la solicitud.";
      return;
    }

    urlInput.value = "";
    titleInput.value = "";
    state.musicRequest = { status: "PROCESSING", requested_title: title || "En revisión" };
    renderMusicStatus();
    statusEl.textContent = "✓ Solicitud enviada. El sistema está verificando si el contenido es permitido.";
  });

  // Canje de fragmentos en Sala de Botín
  const handleRedeem = async (type, btn) => {
    if (!client || !state.player) return;
    const msgEl = document.getElementById("lootStatusMsg");
    btn.disabled = true;
    msgEl.textContent = "Procesando reclamo...";
    const { data, error } = await client.rpc("redeem_loot_fragments", {
      p_player_id: String(state.player.id),
      p_reward_type: type
    });
    if (error || data?.ok === false) {
      msgEl.textContent = data?.error || error?.message || "No se pudo procesar el reclamo.";
      btn.disabled = false;
      return;
    }
    await loadOwnerExtras();
    openLootRoomModal();
    document.getElementById("lootStatusMsg").textContent = "✓ Reclamo enviado a la cola de entregas del Staff.";
  };

  document.getElementById("redeemHextechBtn")?.addEventListener("click", (e) => handleRedeem("HEXTECH", e.currentTarget));
  document.getElementById("redeemSkinBtn")?.addEventListener("click", (e) => handleRedeem("SKIN_1350", e.currentTarget));

  // Cambio de idioma y tecla Escape
  document.getElementById("langToggleBtn")?.addEventListener("click", () => {
    state.lang = state.lang === "es" ? "en" : "es";
    renderProfile();
    window.MembranaMia?.setLang(state.lang);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeSystemQuestModal();
      closeLootRoomModal();
      closeCustomizeModal(true);
      closePoolTierModal();
      window.MembranaMia?.close();
    }
  });
}

/* ==========================================================================
12. INTEGRACIÓN DE MIA (NOVELA LIGERA HUD)
   ========================================================================== */
function buildMiaContext() {
  const p = state.player;
  if (!p) return {};

  const rawMatches = Array.isArray(p.recent_matches)
    ? p.recent_matches
    : (Array.isArray(p.match_history) ? p.match_history : []);

  const recentMatches = rawMatches.slice(0, 5).map(m => ({
    champion: m.champion || m.championName || "Unknown",
    win: Boolean(m.win),
    kda: `${m.kills ?? 0}/${m.deaths ?? 0}/${m.assists ?? 0}`,
    cs_min: m.cs_min ?? m.csPerMin ?? null
  }));

  let lossStreak = 0;
  for (const m of recentMatches) {
    if (!m.win) lossStreak += 1;
    else break;
  }

  return {
    lang: state.lang,
    winrate: p.winrate ?? p.win_rate ?? null,
    win_streak: Number(p.win_streak ?? p.streak ?? 0),
    loss_streak: lossStreak,
    elo_gate: getEloGateNotice(p),
    active_quest: state.activeQuest ? {
      title: state.activeQuest.title,
      progress: `${state.activeQuest.current_progress}/${state.activeQuest.required_matches}`,
      xp_reward: Number(state.activeQuest.xp_reward) || 0
    } : null,
    weekly_bounty: state.weeklyBounty ? {
      title: state.weeklyBounty.bounty_templates?.title || "Contrato semanal",
      status: state.weeklyBounty.status,
      progress: `${Number(state.weeklyBounty.progress) || 0}/${Number(state.weeklyBounty.effective_target) || 1}`
    } : null,
    recent_matches: recentMatches
  };
}

function initMiaAssistant() {
  if (!window.MembranaMia || !state.player) return;

  window.MembranaMia.mount({
    supabase: client,
    session: state.session,
    player: state.player,
    isOwner: isOwner(state.player),
    lang: state.lang,
    context: buildMiaContext()
  });
}

/* ==========================================================================
13. ARRANQUE
   ========================================================================== */
window.addEventListener("DOMContentLoaded", async () => {
  client = initSupabase();
  bindMusicPlayerControls();
  bindStaticModalControls();

  await Promise.all([
    initDataDragon(),
    loadBackgroundCatalog(),
    loadProfileData()
  ]);

  renderProfile();
  initMiaAssistant();
});
