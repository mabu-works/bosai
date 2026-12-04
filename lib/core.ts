/* bosai — shared constants, lookup tables and small utilities.
   Display rules (intensity labels and colours, tsunami wording, WMO
   weather names) follow the conventions shared across the AEGIS family
   (Discord bot, Android app, and the previous bosai implementation).
   Event data comes from A.A.S (A2S) only; the single exception is the
   long-range aggregation on the stats page, which reads the P2P history
   API (see the decision log in README.md). */

// ==========================================
// 📌 Endpoints and timing constants
// ==========================================
// 📊 Stats page only: long-range aggregation over the P2P history API.
export const P2P_HISTORY = "https://api.p2pquake.net/v2/history";
export const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
export const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
// 🔄 Dashboard REST recovery interval (SSE is the primary channel).
export const REFRESH_MS = 30_000;
// 🌧️ Dashboard radar re-draw interval. The JMA nowcast frames advance
// every 10 minutes, but the frame lookup is a small JSON and the
// freshness label is recomputed from nowMs on every render, so a
// 1-minute cycle keeps both the image and its age honest without
// hammering the tile servers (判断記録 #21).
export const RADAR_REFRESH_MS = 60_000;
// 🌦️ Dashboard forecast re-fetch interval. Open-Meteo model runs are
// hourly; 10 minutes is well inside that cadence.
export const FORECAST_REFRESH_MS = 10 * 60_000;
// 🚨 An EEW banner is shown only within 10 minutes of the event.
export const EEW_BANNER_WINDOW_MS = 10 * 60_000;
// 🚨 A tsunami cancellation banner is shown for 6 hours after issue: long
// enough to be seen the same day, short enough to avoid stale confusion.
export const TSUNAMI_CANCEL_BANNER_WINDOW_MS = 6 * 60 * 60_000;
// 🌊 An active tsunami banner is shown for 24 hours after its latest
// issue time. JMA's standard wording for a tsunami forecast (minor sea
// level changes) is that the changes continue "for about a day", and no
// cancellation telegram is issued for that grade, so without a window
// the banner would stay up until the hub's 72-hour retention drops the
// event (the 2026-11-30 13:00 forecast was still displayed on 12-02).
// A situation that genuinely continues is refreshed by follow-up
// telegrams, which move the issue time and restart the window.
export const TSUNAMI_BANNER_WINDOW_MS = 24 * 60 * 60_000;

// 🌊 Whether the active (non-cancelled) tsunami banner is shown at
// nowMs: inside the 24-hour window, with a 60-second future skew
// allowance matching the EEW banner rule.
export function tsunamiBannerVisible(
  v: { time: string; cancelled: boolean } | null,
  nowMs: number,
): boolean {
  if (!v || v.cancelled) return false;
  const ms = parseJstTime(v.time)?.getTime() ?? null;
  if (ms === null) return false;
  return nowMs - ms <= TSUNAMI_BANNER_WINDOW_MS && ms - nowMs <= 60_000;
}
// 🏃 A lifted evacuation order stays visible as a lift notice for the
// same 6 hours (the active set itself drops it immediately).
export const EVACUATION_LIFTED_WINDOW_MS = 6 * 60 * 60_000;
// 🛣️ A lifted road closure stays visible as a lift notice for the
// same 6 hours (DESIGN #24; the active set drops it immediately).
export const ROAD_CLOSURE_LIFTED_WINDOW_MS = 6 * 60 * 60_000;
// 🌋 Quakes at the same time whose hypocentres are within 30 km are
// treated as the same event even when the reported names differ.
export const HYPOCENTER_NEAR_KM = 30;
// 🧠 Open-Meteo model selection is explicit and order-sensitive: the first
// model (jma_seamless) drives the current block and response grid, while
// precipitation probability is read from ecmwf_ifs025 because the JMA
// models do not provide it.
export const FORECAST_MODELS = "jma_seamless,ecmwf_ifs025";
export const FORECAST_MODEL_NOTE = "予報: Open-Meteo（気温・天気: 気象庁モデル MSM/GSM、降水確率: ECMWF IFS）";
// 🌧️ JMA precipitation nowcast tiles (free, no key).
// Tile URL shape: .../nowc/{basetime}/none/{validtime}/surf/hrpns/{z}/{x}/{y}.png
export const JMA_NOWCAST_TARGET_TIMES = "https://www.jma.go.jp/bosai/jmatile/data/nowc/targetTimes_N1.json";
export const JMA_NOWCAST_TILE_URL =
  "https://www.jma.go.jp/bosai/jmatile/data/nowc/{basetime}/none/{validtime}/surf/hrpns/{z}/{x}/{y}.png";
// 🖼️ Radar frames older than this are flagged as possibly stale.
export const RADAR_STALE_MS = 20 * 60_000;

// ==========================================
// 📋 List display caps
// ==========================================
// 📋 Dashboard list sections (DESIGN #22): bulk sections lead
// with a summary — the newest `limit` items plus the total count —
// and expand client-side (the data is already fetched). Returns
// the visible slice and how many items stay hidden; with no limit
// or when expanded, everything is shown.
export function cappedItems<T>(
  items: readonly T[],
  limit: number | undefined,
  expanded: boolean,
): { shown: T[]; hiddenCount: number } {
  if (limit === undefined || expanded || items.length <= limit) {
    return { shown: [...items], hiddenCount: 0 };
  }
  return { shown: items.slice(0, limit), hiddenCount: items.length - limit };
}

// ==========================================
// 🏷️ Display tables
// ==========================================
// 📈 Intensity code → web label ("5弱" style; maps use the bot's "5-"
// style, which lives in lib/map-geo.ts).
export const SCALE_LABELS: Record<number, string> = { 10: "1", 20: "2", 30: "3", 40: "4", 45: "5弱", 50: "5強", 55: "6弱", 60: "6強", 70: "7" };
// 🎨 Web intensity colours (same five bands as the AEGIS Android app).
export const SCALE_COLORS: { min: number; color: string; cls: string }[] = [
  { min: 45, color: "#c93a3a", cls: "scale-5" },
  { min: 40, color: "#d97a2b", cls: "scale-4" },
  { min: 30, color: "#a8871d", cls: "scale-3" },
  { min: 20, color: "#3e6b9e", cls: "scale-2" },
  { min: 10, color: "#54687f", cls: "scale-1" },
];

// 🌊 津波の見通し (A.A.S の tsunamiKind) → 表示文。文言の正は
// Aegis Bot の TSUNAMI_KIND_TEXTS (aegis-bot src/scale.ts) で、
// Aegis 系全体統一・段階 1 (判断記録 #14) で Bot 文言へ統一した。
// ハブの語彙は閉じており (tsunamiKind 7 値)、全値を欠かさず収録
// すること。欠けた値は詳細ページ・ダッシュボードで津波の行が
// 無言で消える (判断記録 #9)。ページ側は文の形 (embed)、地図
// パネルは短い正規語 (term) と、Bot と同じ 2 形を使い分ける
export const TSUNAMI_LABELS: Record<string, string> = {
  None: "津波の心配はありません",
  NonEffective: "若干の海面変動が予想されますが、津波被害の心配はありません",
  Forecast: "若干の海面変動の可能性があります",
  Advisory: "津波注意報が発表されています",
  Warning: "津波警報が発表されています",
  Checking: "調査中",
  Unknown: "調査中",
};

// 🌊 津波の見通しの短い正規語 (地図パネル用、Bot の term と同一)
export const TSUNAMI_TERMS: Record<string, string> = {
  None: "心配なし",
  NonEffective: "若干の海面変動（心配なし）",
  Forecast: "若干の海面変動",
  Advisory: "津波注意報",
  Warning: "津波警報",
  Checking: "調査中",
  Unknown: "調査中",
};

// 🌊 津波の見通しの表示文 (ページ側)。国外イベントの "Unknown" は
// 「情報が無い」の意味 (津波情報を含まないデータセット由来) の
// ため Bot と同じく「情報なし」へ振り替える。表に無い値は生の
// 内部値を出さず "Unknown" の文へ倒す
export function tsunamiKindLabel(kind: string | null | undefined, foreign = false): string {
  if (foreign && kind === "Unknown") return "情報なし";
  return TSUNAMI_LABELS[kind ?? ""] ?? TSUNAMI_LABELS["Unknown"];
}

// 🌊 津波の見通しの短い正規語 (地図パネル側)。値が無ければ null
// (パネルは行自体を出さない)。振替・フォールバックは文の形と同一
export function tsunamiKindTerm(kind: string | null | undefined, foreign = false): string | null {
  if (!kind) return null;
  if (foreign && kind === "Unknown") return "情報なし";
  return TSUNAMI_TERMS[kind] ?? TSUNAMI_TERMS["Unknown"];
}

// 🏷️ 地震の報種別ラベル (Bot の quakeKindLabel と同一規則、共通仕様
// §3.3)。国外は「国外地震情報」、国内で震度速報 (ScalePrompt) のみ
// の段階は「震度速報」、それ以外は「震源・震度情報」。入力は単一
// レコード (issueType) でも統合レコード (types) でもよい: 統合
// レコードでは詳細系の電文が 1 件でも混ざれば詳細段階として扱う
// (Bot が電文ごとに付けるラベルの「最も進んだ段階」に一致する)
export interface QuakeKindRef {
  foreign?: boolean;
  issueType?: string;
  types?: readonly string[];
}

export function quakeKindLabel(e: QuakeKindRef): string {
  if (e.foreign) return "国外地震情報";
  const types = e.types ?? (e.issueType ? [e.issueType] : []);
  if (types.length > 0 && types.every((t) => t === "ScalePrompt")) return "震度速報";
  return "震源・震度情報";
}
// 🌊 津波電文のグレード (A.A.S の grade) → 表示文。ハブの grade
// 語彙は 5 値 (MajorWarning / Warning / Watch / Forecast /
// Unknown) で閉じており、ラベルを持つ 4 値を欠かさず収録する
// こと。欠けた値は区域表などで生の英語が表示される (判断記録
// #11)。イベントレベルの "Unknown" はラベルを持たず、表示種別は
// tsunamiDisplayGrade で区域から導出する。文言は Bot の区域
// グレード表と同一 (判断記録 #14)
export const GRADE_LABELS: Record<string, string> = { MajorWarning: "大津波警報", Warning: "津波警報", Watch: "津波注意報", Forecast: "津波予報" };
export const GRADE_RANK: Record<string, number> = { MajorWarning: 3, Warning: 2, Watch: 1, Forecast: 0 };

// 🌊 津波の区域 (表示ヘルパーが必要とする最小形)。
export interface TsunamiAreaRef {
  name: string;
  grade: string;
  maxHeightValue?: number | null;
  cancelled?: boolean;
}

// 🌊 イベントの表示用グレード。イベントレベルのグレードが既知なら
// それを使い、"Unknown"・欠落・未知値のときは未解除の区域から最強
// のグレードを導出する (ハブの規約では、津波予報のみの発表はイベ
// ントレベルが "Unknown" で区域がすべて Forecast になる)。導出で
// きなければ null (呼び出し側は中立な「津波情報」に落とす)。
export function tsunamiDisplayGrade(
  grade: string | null | undefined,
  areas: readonly TsunamiAreaRef[]
): string | null {
  if (grade && GRADE_LABELS[grade]) return grade;
  let best: string | null = null;
  for (const a of areas) {
    if (a.cancelled || !GRADE_LABELS[a.grade]) continue;
    if (best === null || (GRADE_RANK[a.grade] ?? 0) > (GRADE_RANK[best] ?? 0)) best = a.grade;
  }
  return best;
}

// 🌊 表示用グレードのラベル (導出できなければ null)。
export function tsunamiGradeLabel(grade: string | null | undefined, areas: readonly TsunamiAreaRef[]): string | null {
  const g = tsunamiDisplayGrade(grade, areas);
  return g ? GRADE_LABELS[g] : null;
}

// 🌊 最も強い区域 (グレード順位→予想高さの順で一意に決まる場合の
// み)。同点の場合は「最も強い区域」と名指しできないため null を返
// す (2026-11-30 の津波予報では31区域すべてが同点だった)。
export function strongestTsunamiArea<T extends TsunamiAreaRef>(areas: readonly T[]): T | null {
  const active = areas.filter((a) => !a.cancelled);
  if (active.length === 0) return null;
  const keyOf = (a: T): [number, number] => [GRADE_RANK[a.grade] ?? 0, a.maxHeightValue ?? -1];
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

export const WMO_WEATHER: Record<number, string> = {
  0: "快晴", 1: "晴れ", 2: "一部曇り", 3: "曇り", 45: "霧", 48: "霧",
  51: "霧雨", 53: "霧雨", 55: "霧雨", 56: "着氷性の霧雨", 57: "着氷性の霧雨",
  61: "雨", 63: "雨", 65: "大雨", 66: "着氷性の雨", 67: "着氷性の雨",
  71: "雪", 73: "雪", 75: "大雪", 77: "雪あられ",
  80: "にわか雨", 81: "にわか雨", 82: "激しい雨", 85: "雪", 86: "雪",
  95: "雷雨", 96: "雷雨（雹）", 99: "雷雨（雹）",
};
export const WMO_EMOJI: Record<number, string> = {
  0: "☀", 1: "🌤", 2: "⛅", 3: "☁", 45: "🌫", 48: "🌫",
  51: "🌦", 53: "🌦", 55: "🌦", 56: "🌧", 57: "🌧",
  61: "🌧", 63: "🌧", 65: "🌧", 66: "🌧", 67: "🌧",
  71: "🌨", 73: "🌨", 75: "🌨", 77: "🌨",
  80: "🌦", 81: "🌦", 82: "⛈", 85: "🌨", 86: "🌨",
  95: "⛈", 96: "⛈", 99: "⛈",
};

// ⚠️ 警報・注意報の鮮度ガード。ハブの警報データが気象庁の新シス
// テム移行前のスナップショットで凍結している間、古い発表を「現在
// の警報」として表示しないための判定 (判断記録 #12)。
export const WARNING_STALE_MS = 24 * 60 * 60_000;

// ⚠️ 時刻文字列をミリ秒に変換する。JST 表記 ("2026/11/30 13:00:00")
// と ISO 8601 (オフセット付き) の両形式を受ける。
function timeMsOf(s: string | null | undefined): number | null {
  if (typeof s !== "string" || !s) return null;
  const jst = parseJstTime(s);
  if (jst) return jst.getTime();
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

// ⚠️ 警報リストが陳腐化しているか。最新のイベント (reportDatetime、
// 読めなければ updatedAt で代替) が WARNING_STALE_MS より古ければ
// 陳腐化とみなす。鮮度を確認できる時刻が1件も無ければ「現在」と
// は表示しない (陳腐化側に倒す)。空リストは対象外 (false)。
export function warningsAreStale(
  warnings: readonly { reportDatetime?: string | null; updatedAt?: string | null }[],
  nowMs: number
): boolean {
  if (warnings.length === 0) return false;
  let newest: number | null = null;
  for (const w of warnings) {
    const t = timeMsOf(w.reportDatetime) ?? timeMsOf(w.updatedAt);
    if (t !== null && (newest === null || t > newest)) newest = t;
  }
  if (newest === null) return true;
  return nowMs - newest > WARNING_STALE_MS;
}

// ==========================================
// 🧰 Utilities
// ==========================================
// 🔢 Coerce a number or numeric string; anything else becomes null.
export function numOrNull(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

// 🕐 Parse a JST timestamp "2026/11/19 06:41:00" into a Date (null on failure).
export function parseJstTime(s: unknown): Date | null {
  if (typeof s !== "string" || !s) return null;
  const d = new Date(s.replaceAll("/", "-").replace(" ", "T") + "+09:00");
  return Number.isNaN(d.getTime()) ? null : d;
}
// 🕐 Alias kept for the stats-side code that speaks in P2P terms.
export const parseP2pTime = parseJstTime;

// 🕐 Format a Date as "M/D H:mm".
export function fmtTime(d: Date | null): string {
  if (!d) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// 🕐 Format a Date as "M/D H:mm" in JST regardless of the viewer's
// device timezone. fmtTime uses local getters, so labelling its
// output 「日本時間」 would be a lie on a non-JST device; this
// variant pins the zone, which is what lets the dashboard's
// freshness line carry the （日本時間） label truthfully.
const JST_TIME_FORMAT = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
export function fmtTimeJst(d: Date | null): string {
  if (!d || Number.isNaN(d.getTime())) return "";
  const parts = JST_TIME_FORMAT.formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("month")}/${get("day")} ${get("hour")}:${get("minute")}`;
}

// 🕐 Parse either timestamp dialect the hub emits: the JST text form
// ("2026/11/30 13:00:00", handled by parseJstTime) or ISO 8601 with an
// offset (event updatedAt values). Null when neither parses.
export function parseAnyTime(s: unknown): Date | null {
  const jst = parseJstTime(s);
  if (jst) return jst;
  if (typeof s !== "string" || !s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

// 🌐 Fetch JSON with a timeout.
export async function fetchJson(url: string, timeoutMs = 12_000): Promise<unknown> {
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

// 📈 Intensity code → display label ("不明" when unknown).
export function scaleLabel(scale: number): string {
  if (!Number.isFinite(scale) || scale <= 0) return "不明";
  return SCALE_LABELS[scale] ?? String(scale);
}
// 📰 Summary wording for the strongest intensity. Observation-less
// events (foreign telegrams arrive with maxScale -1) read
// 「震度観測なし」, never 「最大震度 不明」; the detail headline's
// badge is omitted for the same events so the two never disagree.
export function maxScaleText(scale: number): string {
  return scale >= 0 ? `最大震度 ${scaleLabel(scale)}` : "震度観測なし";
}
// 🏷️ Whether a headline intensity badge is shown. Observation-less
// events (maxScale < 0) get no badge — it would read 「不明」 next to
// the 「震度観測なし」 summary (判断記録 #10). Single source for the
// detail page, the dashboard cards and the quakes list.
export function showScaleBadge(scale: number): boolean {
  return scale >= 0;
}
// 🎨 Colour band for an intensity code.
export function scaleStyle(scale: number): { min?: number; color: string; cls: string } {
  for (const s of SCALE_COLORS) if (scale >= s.min) return s;
  return { color: "#3a465c", cls: "scale-unknown" };
}
// ⬇️ Depth wording (the value only — callers supply the 「深さ」 label or
// prefix, so the unknown case is just 「不明」, like scaleLabel). -1 is the
// "unknown" sentinel; JMA reports very shallow quakes with depth 0, which
// reads as 「ごく浅い」.
export function depthLabel(depthKm: number | null | undefined): string {
  if (depthKm === null || depthKm === undefined) return "不明";
  if (depthKm < 0) return "不明";
  if (depthKm === 0) return "ごく浅い";
  return `約${depthKm}km`;
}
// 📍 Hypocentre coordinates as 「北緯51.6度 東経177度」 ("" when either
// coordinate is missing or invalid). Foreign telegrams carry coordinates
// but no domestic observation points, so the detail page shows the
// position in this form.
export function coordLabel(lat: number | null | undefined, lon: number | null | undefined): string {
  if (lat === null || lat === undefined || lon === null || lon === undefined) return "";
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "";
  const fmt = (v: number) => String(Math.round(Math.abs(v) * 100) / 100);
  return `${lat >= 0 ? "北緯" : "南緯"}${fmt(lat)}度 ${lon >= 0 ? "東経" : "西経"}${fmt(lon)}度`;
}
// 📍 Great-circle distance in km (used by the hypocentre proximity merge).
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

// 🌧️ JMA tile timestamps "20261122010000" are UTC, not JST (verified against
// live data: at 04:57 UTC the newest frame was 045500). Parsing them as JST
// would make the freshest radar frame look about 9 hours old.
export function parseJmaTime14(s: unknown): Date | null {
  if (typeof s !== "string" || !/^\d{14}$/.test(s)) return null;
  const iso = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(8, 10)}:${s.slice(10, 12)}:${s.slice(12, 14)}Z`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}
// 🌡️ Temperatures render with one decimal; other quantities round whole.
export function formatTemp(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return `${(Math.round(v * 10) / 10).toFixed(1)}°`;
}
export function formatRound(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return String(Math.round(v));
}
// 🖼️ The newest nowcast frame is the first entry of targetTimes_N1.json.
export interface NowcastTarget {
  basetime: string;
  validtime: string;
  valid: Date;
}
export function parseNowcastTargets(data: unknown): NowcastTarget | null {
  if (!Array.isArray(data) || data.length === 0) return null;
  const first = data[0] as { basetime?: unknown; validtime?: unknown } | null;
  const basetime = String(first?.basetime ?? "");
  const validtime = String(first?.validtime ?? "");
  const valid = parseJmaTime14(validtime);
  if (!basetime || !valid) return null;
  return { basetime, validtime, valid };
}
// 🖼️ Human-readable radar age plus a staleness flag.
export function radarFreshness(validDate: Date | null, nowMs = Date.now()): { text: string; stale: boolean; ageMin: number | null } {
  if (!validDate) return { text: "", stale: false, ageMin: null };
  const ageMin = Math.max(0, Math.round((nowMs - validDate.getTime()) / 60_000));
  return { text: `約${ageMin}分前の観測`, stale: nowMs - validDate.getTime() > RADAR_STALE_MS, ageMin };
}
