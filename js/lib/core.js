// ==========================================
// 🧰 共通基盤
// 時刻・数値の変換、取得ヘルパー、震度・津波などの表示規則と、
// 全体で使う定数をまとめる。
// ==========================================

const P2P_HISTORY = "https://api.p2pquake.net/v2/history";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const REFRESH_MS = 3e4;
const RADAR_REFRESH_MS = 6e4;
const FORECAST_REFRESH_MS = 10 * 6e4;
const EEW_BANNER_WINDOW_MS = 10 * 6e4;
const TSUNAMI_CANCEL_BANNER_WINDOW_MS = 6 * 60 * 6e4;
const TSUNAMI_BANNER_WINDOW_MS = 24 * 60 * 6e4;
function tsunamiBannerVisible(v, nowMs) {
  if (!v || v.cancelled) return false;
  const ms = parseJstTime(v.time)?.getTime() ?? null;
  if (ms === null) return false;
  return nowMs - ms <= TSUNAMI_BANNER_WINDOW_MS && ms - nowMs <= 6e4;
}
const EVACUATION_LIFTED_WINDOW_MS = 6 * 60 * 6e4;
const ROAD_CLOSURE_LIFTED_WINDOW_MS = 6 * 60 * 6e4;
const HYPOCENTER_NEAR_KM = 30;
const FORECAST_MODELS = "jma_seamless,ecmwf_ifs025";
const FORECAST_MODEL_NOTE =
  "\u4E88\u5831: Open-Meteo\uFF08\u6C17\u6E29\u30FB\u5929\u6C17: \u6C17\u8C61\u5E81\u30E2\u30C7\u30EB MSM/GSM\u3001\u964D\u6C34\u78BA\u7387: ECMWF IFS\uFF09";
const JMA_NOWCAST_TARGET_TIMES = "https://www.jma.go.jp/bosai/jmatile/data/nowc/targetTimes_N1.json";
const JMA_NOWCAST_TILE_URL =
  "https://www.jma.go.jp/bosai/jmatile/data/nowc/{basetime}/none/{validtime}/surf/hrpns/{z}/{x}/{y}.png";
const RADAR_STALE_MS = 20 * 6e4;
function cappedItems(items, limit, expanded) {
  if (limit === void 0 || expanded || items.length <= limit) {
    return { shown: [...items], hiddenCount: 0 };
  }
  return { shown: items.slice(0, limit), hiddenCount: items.length - limit };
}
const SCALE_LABELS = {
  10: "1",
  20: "2",
  30: "3",
  40: "4",
  45: "5\u5F31",
  50: "5\u5F37",
  55: "6\u5F31",
  60: "6\u5F37",
  70: "7",
};
const SCALE_COLORS = [
  { min: 45, color: "#c93a3a", cls: "scale-5" },
  { min: 40, color: "#d97a2b", cls: "scale-4" },
  { min: 30, color: "#a8871d", cls: "scale-3" },
  { min: 20, color: "#3e6b9e", cls: "scale-2" },
  { min: 10, color: "#54687f", cls: "scale-1" },
];
const TSUNAMI_LABELS = {
  None: "\u6D25\u6CE2\u306E\u5FC3\u914D\u306F\u3042\u308A\u307E\u305B\u3093",
  NonEffective:
    "\u82E5\u5E72\u306E\u6D77\u9762\u5909\u52D5\u304C\u4E88\u60F3\u3055\u308C\u307E\u3059\u304C\u3001\u6D25\u6CE2\u88AB\u5BB3\u306E\u5FC3\u914D\u306F\u3042\u308A\u307E\u305B\u3093",
  Forecast: "\u82E5\u5E72\u306E\u6D77\u9762\u5909\u52D5\u306E\u53EF\u80FD\u6027\u304C\u3042\u308A\u307E\u3059",
  Advisory: "\u6D25\u6CE2\u6CE8\u610F\u5831\u304C\u767A\u8868\u3055\u308C\u3066\u3044\u307E\u3059",
  Warning: "\u6D25\u6CE2\u8B66\u5831\u304C\u767A\u8868\u3055\u308C\u3066\u3044\u307E\u3059",
  Checking: "\u8ABF\u67FB\u4E2D",
  Unknown: "\u8ABF\u67FB\u4E2D",
};
const TSUNAMI_TERMS = {
  None: "\u5FC3\u914D\u306A\u3057",
  NonEffective: "\u82E5\u5E72\u306E\u6D77\u9762\u5909\u52D5\uFF08\u5FC3\u914D\u306A\u3057\uFF09",
  Forecast: "\u82E5\u5E72\u306E\u6D77\u9762\u5909\u52D5",
  Advisory: "\u6D25\u6CE2\u6CE8\u610F\u5831",
  Warning: "\u6D25\u6CE2\u8B66\u5831",
  Checking: "\u8ABF\u67FB\u4E2D",
  Unknown: "\u8ABF\u67FB\u4E2D",
};
function tsunamiKindLabel(kind, foreign = false) {
  if (foreign && kind === "Unknown") return "\u60C5\u5831\u306A\u3057";
  return TSUNAMI_LABELS[kind ?? ""] ?? TSUNAMI_LABELS["Unknown"];
}
function tsunamiKindTerm(kind, foreign = false) {
  if (!kind) return null;
  if (foreign && kind === "Unknown") return "\u60C5\u5831\u306A\u3057";
  return TSUNAMI_TERMS[kind] ?? TSUNAMI_TERMS["Unknown"];
}
function quakeKindLabel(e) {
  if (e.foreign) return "\u56FD\u5916\u5730\u9707\u60C5\u5831";
  const types = e.types ?? (e.issueType ? [e.issueType] : []);
  if (types.length > 0 && types.every((t) => t === "ScalePrompt")) return "\u9707\u5EA6\u901F\u5831";
  return "\u9707\u6E90\u30FB\u9707\u5EA6\u60C5\u5831";
}
const GRADE_LABELS = {
  MajorWarning: "\u5927\u6D25\u6CE2\u8B66\u5831",
  Warning: "\u6D25\u6CE2\u8B66\u5831",
  Watch: "\u6D25\u6CE2\u6CE8\u610F\u5831",
  Forecast: "\u6D25\u6CE2\u4E88\u5831",
};
const GRADE_RANK = { MajorWarning: 3, Warning: 2, Watch: 1, Forecast: 0 };
function tsunamiDisplayGrade(grade, areas) {
  if (grade && GRADE_LABELS[grade]) return grade;
  let best = null;
  for (const a of areas) {
    if (a.cancelled || !GRADE_LABELS[a.grade]) continue;
    if (best === null || (GRADE_RANK[a.grade] ?? 0) > (GRADE_RANK[best] ?? 0)) best = a.grade;
  }
  return best;
}
function tsunamiGradeLabel(grade, areas) {
  const g = tsunamiDisplayGrade(grade, areas);
  return g ? GRADE_LABELS[g] : null;
}
function strongestTsunamiArea(areas) {
  const active = areas.filter((a) => !a.cancelled);
  if (active.length === 0) return null;
  const keyOf = (a) => [GRADE_RANK[a.grade] ?? 0, a.maxHeightValue ?? -1];
  let best = active[0];
  let bestKey = keyOf(best);
  let winners = 1;
  for (const a of active.slice(1)) {
    const k = keyOf(a);
    if (k[0] > bestKey[0] || (k[0] === bestKey[0] && k[1] > bestKey[1])) {
      best = a;
      bestKey = k;
      winners = 1;
    } else if (k[0] === bestKey[0] && k[1] === bestKey[1]) {
      winners += 1;
    }
  }
  return winners === 1 ? best : null;
}
const WMO_WEATHER = {
  0: "\u5FEB\u6674",
  1: "\u6674\u308C",
  2: "\u4E00\u90E8\u66C7\u308A",
  3: "\u66C7\u308A",
  45: "\u9727",
  48: "\u9727",
  51: "\u9727\u96E8",
  53: "\u9727\u96E8",
  55: "\u9727\u96E8",
  56: "\u7740\u6C37\u6027\u306E\u9727\u96E8",
  57: "\u7740\u6C37\u6027\u306E\u9727\u96E8",
  61: "\u96E8",
  63: "\u96E8",
  65: "\u5927\u96E8",
  66: "\u7740\u6C37\u6027\u306E\u96E8",
  67: "\u7740\u6C37\u6027\u306E\u96E8",
  71: "\u96EA",
  73: "\u96EA",
  75: "\u5927\u96EA",
  77: "\u96EA\u3042\u3089\u308C",
  80: "\u306B\u308F\u304B\u96E8",
  81: "\u306B\u308F\u304B\u96E8",
  82: "\u6FC0\u3057\u3044\u96E8",
  85: "\u96EA",
  86: "\u96EA",
  95: "\u96F7\u96E8",
  96: "\u96F7\u96E8\uFF08\u96F9\uFF09",
  99: "\u96F7\u96E8\uFF08\u96F9\uFF09",
};
const WMO_EMOJI = {
  0: "\u2600",
  1: "\u{1F324}",
  2: "\u26C5",
  3: "\u2601",
  45: "\u{1F32B}",
  48: "\u{1F32B}",
  51: "\u{1F326}",
  53: "\u{1F326}",
  55: "\u{1F326}",
  56: "\u{1F327}",
  57: "\u{1F327}",
  61: "\u{1F327}",
  63: "\u{1F327}",
  65: "\u{1F327}",
  66: "\u{1F327}",
  67: "\u{1F327}",
  71: "\u{1F328}",
  73: "\u{1F328}",
  75: "\u{1F328}",
  77: "\u{1F328}",
  80: "\u{1F326}",
  81: "\u{1F326}",
  82: "\u26C8",
  85: "\u{1F328}",
  86: "\u{1F328}",
  95: "\u26C8",
  96: "\u26C8",
  99: "\u26C8",
};
const WARNING_STALE_MS = 24 * 60 * 6e4;
function timeMsOf(s) {
  if (typeof s !== "string" || !s) return null;
  const jst = parseJstTime(s);
  if (jst) return jst.getTime();
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}
function warningsAreStale(warnings, nowMs) {
  if (warnings.length === 0) return false;
  let newest = null;
  for (const w of warnings) {
    const t = timeMsOf(w.reportDatetime) ?? timeMsOf(w.updatedAt);
    if (t !== null && (newest === null || t > newest)) newest = t;
  }
  if (newest === null) return true;
  return nowMs - newest > WARNING_STALE_MS;
}
function numOrNull(v) {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}
function parseJstTime(s) {
  if (typeof s !== "string" || !s) return null;
  const d = /* @__PURE__ */ new Date(s.replaceAll("/", "-").replace(" ", "T") + "+09:00");
  return Number.isNaN(d.getTime()) ? null : d;
}
const parseP2pTime = parseJstTime;
function fmtTime(d) {
  if (!d) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
const JST_TIME_FORMAT = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
function fmtTimeJst(d) {
  if (!d || Number.isNaN(d.getTime())) return "";
  const parts = JST_TIME_FORMAT.formatToParts(d);
  const get = (type) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("month")}/${get("day")} ${get("hour")}:${get("minute")}`;
}
function parseAnyTime(s) {
  const jst = parseJstTime(s);
  if (jst) return jst;
  if (typeof s !== "string" || !s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}
async function fetchJson(url, timeoutMs = 12e3) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}
function scaleLabel(scale) {
  if (!Number.isFinite(scale) || scale <= 0) return "\u4E0D\u660E";
  return SCALE_LABELS[scale] ?? String(scale);
}
function maxScaleText(scale) {
  return scale >= 0 ? `\u6700\u5927\u9707\u5EA6 ${scaleLabel(scale)}` : "\u9707\u5EA6\u89B3\u6E2C\u306A\u3057";
}
function showScaleBadge(scale) {
  return scale >= 0;
}
function scaleStyle(scale) {
  for (const s of SCALE_COLORS) if (scale >= s.min) return s;
  return { color: "#3a465c", cls: "scale-unknown" };
}
function depthLabel(depthKm) {
  if (depthKm === null || depthKm === void 0) return "\u4E0D\u660E";
  if (depthKm < 0) return "\u4E0D\u660E";
  if (depthKm === 0) return "\u3054\u304F\u6D45\u3044";
  return `\u7D04${depthKm}km`;
}
function coordLabel(lat, lon) {
  if (lat === null || lat === void 0 || lon === null || lon === void 0) return "";
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "";
  const fmt = (v) => String(Math.round(Math.abs(v) * 100) / 100);
  return `${lat >= 0 ? "\u5317\u7DEF" : "\u5357\u7DEF"}${fmt(lat)}\u5EA6 ${lon >= 0 ? "\u6771\u7D4C" : "\u897F\u7D4C"}${fmt(lon)}\u5EA6`;
}
function haversineKm(lat1, lon1, lat2, lon2) {
  const r = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}
function parseJmaTime14(s) {
  if (typeof s !== "string" || !/^\d{14}$/.test(s)) return null;
  const iso = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(8, 10)}:${s.slice(10, 12)}:${s.slice(12, 14)}Z`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}
function formatTemp(v) {
  if (v === null || v === void 0 || !Number.isFinite(v)) return "\u2014";
  return `${(Math.round(v * 10) / 10).toFixed(1)}\xB0`;
}
function formatRound(v) {
  if (v === null || v === void 0 || !Number.isFinite(v)) return "\u2014";
  return String(Math.round(v));
}
function parseNowcastTargets(data) {
  if (!Array.isArray(data) || data.length === 0) return null;
  const first = data[0];
  const basetime = String(first?.basetime ?? "");
  const validtime = String(first?.validtime ?? "");
  const valid = parseJmaTime14(validtime);
  if (!basetime || !valid) return null;
  return { basetime, validtime, valid };
}
function radarFreshness(validDate, nowMs = Date.now()) {
  if (!validDate) return { text: "", stale: false, ageMin: null };
  const ageMin = Math.max(0, Math.round((nowMs - validDate.getTime()) / 6e4));
  return {
    text: `\u7D04${ageMin}\u5206\u524D\u306E\u89B3\u6E2C`,
    stale: nowMs - validDate.getTime() > RADAR_STALE_MS,
    ageMin,
  };
}
export {
  EEW_BANNER_WINDOW_MS,
  EVACUATION_LIFTED_WINDOW_MS,
  FORECAST_MODELS,
  FORECAST_MODEL_NOTE,
  FORECAST_REFRESH_MS,
  FORECAST_URL,
  GEOCODING_URL,
  GRADE_LABELS,
  GRADE_RANK,
  HYPOCENTER_NEAR_KM,
  JMA_NOWCAST_TARGET_TIMES,
  JMA_NOWCAST_TILE_URL,
  P2P_HISTORY,
  RADAR_REFRESH_MS,
  RADAR_STALE_MS,
  REFRESH_MS,
  ROAD_CLOSURE_LIFTED_WINDOW_MS,
  SCALE_COLORS,
  SCALE_LABELS,
  TSUNAMI_BANNER_WINDOW_MS,
  TSUNAMI_CANCEL_BANNER_WINDOW_MS,
  TSUNAMI_LABELS,
  TSUNAMI_TERMS,
  WARNING_STALE_MS,
  WMO_EMOJI,
  WMO_WEATHER,
  cappedItems,
  coordLabel,
  depthLabel,
  fetchJson,
  fmtTime,
  fmtTimeJst,
  formatRound,
  formatTemp,
  haversineKm,
  maxScaleText,
  numOrNull,
  parseAnyTime,
  parseJmaTime14,
  parseJstTime,
  parseNowcastTargets,
  parseP2pTime,
  quakeKindLabel,
  radarFreshness,
  scaleLabel,
  scaleStyle,
  showScaleBadge,
  strongestTsunamiArea,
  tsunamiBannerVisible,
  tsunamiDisplayGrade,
  tsunamiGradeLabel,
  tsunamiKindLabel,
  tsunamiKindTerm,
  warningsAreStale,
};
