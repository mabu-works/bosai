// ==========================================
// 📊 統計とアメダスのデータ処理
// 地震履歴の集計と、アメダス観測の行データの構築を担う。
// ==========================================

import { fetchJson, numOrNull, P2P_HISTORY, parseJstTime } from "./core.js";
const AMEDAS_TABLE_URL = "/api/a2s/master/amedas";
const AMEDAS_LATEST_URL = "https://www.jma.go.jp/bosai/amedas/data/latest_time.txt";
const AMEDAS_MAP_URL = (ts) => `https://www.jma.go.jp/bosai/amedas/data/map/${ts}.json`;
const WIND_DIRS = [
  "\u5317",
  "\u5317\u5317\u6771",
  "\u5317\u6771",
  "\u6771\u5317\u6771",
  "\u6771",
  "\u6771\u5357\u6771",
  "\u5357\u6771",
  "\u5357\u5357\u6771",
  "\u5357",
  "\u5357\u5357\u897F",
  "\u5357\u897F",
  "\u897F\u5357\u897F",
  "\u897F",
  "\u897F\u5317\u897F",
  "\u5317\u897F",
  "\u5317\u5317\u897F",
];
function amedasValue(v) {
  if (!Array.isArray(v) || v[0] === null || v[0] === void 0) return null;
  return numOrNull(v[0]);
}
function amedasTimestamp(latest) {
  const p2 = (n) => String(n).padStart(2, "0");
  return `${latest.getFullYear()}${p2(latest.getMonth() + 1)}${p2(latest.getDate())}${p2(latest.getHours())}${p2(Math.floor(latest.getMinutes() / 10) * 10)}00`;
}
function buildAmedasRows(table, data) {
  if (!table || typeof table !== "object") return [];
  const dataRec = data ?? {};
  return Object.entries(table)
    .map(([code, st]) => {
      const d = dataRec[code] ?? {};
      return {
        name: String(st?.kjName ?? code),
        temp: amedasValue(d.temp),
        humidity: amedasValue(d.humidity),
        precip10: amedasValue(d.precipitation10m),
        wind: amedasValue(d.wind),
        windDir: amedasValue(d.windDirection),
        snow: amedasValue(d.snow),
        pressure: amedasValue(d.pressure),
      };
    })
    .filter((r) => r.temp !== null || r.precip10 !== null || r.wind !== null)
    .sort((a, b) => a.name.localeCompare(b.name, "ja"));
}
function parseHistoryQuake(entry) {
  if (!entry || typeof entry !== "object") return null;
  const e = entry;
  const eq = e.earthquake ?? {};
  const time = typeof eq.time === "string" ? eq.time : typeof e.issue?.time === "string" ? e.issue.time : "";
  if (!time) return null;
  return {
    id: String(e.id ?? ""),
    time,
    hypocenter: typeof eq.hypocenter?.name === "string" ? eq.hypocenter.name : "",
    maxScale: numOrNull(eq.maxScale) ?? -1,
    magnitude: numOrNull(eq.magnitude?.value),
    depthKm: numOrNull(eq.depth?.value),
    points: (Array.isArray(e.points) ? e.points : []).map((p) => ({
      pref: String(p?.pref ?? ""),
      addr: String(p?.addr ?? ""),
      scale: numOrNull(p?.scale) ?? -1,
    })),
  };
}
const STATS_SCALE_ORDER = [70, 60, 55, 50, 45, 40, 30, 20, 10];
function aggregateQuakeStats(records, days, nowMs = Date.now()) {
  const from = nowMs - days * 24 * 36e5;
  const inRange = records.filter((r) => {
    const t = parseJstTime(r.time);
    return t !== null && t.getTime() >= from && t.getTime() <= nowMs + 36e5;
  });
  const byScale = /* @__PURE__ */ new Map();
  const byPref = /* @__PURE__ */ new Map();
  const byDay = /* @__PURE__ */ new Map();
  for (const r of inRange) {
    if (r.maxScale > 0) byScale.set(r.maxScale, (byScale.get(r.maxScale) ?? 0) + 1);
    const prefs = new Set(r.points.map((p) => p.pref).filter(Boolean));
    for (const pref of prefs) byPref.set(pref, (byPref.get(pref) ?? 0) + 1);
    const t = parseJstTime(r.time);
    const day = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
    byDay.set(day, (byDay.get(day) ?? 0) + 1);
  }
  const unknownCount = inRange.filter((r) => !STATS_SCALE_ORDER.includes(r.maxScale)).length;
  return {
    total: inRange.length,
    byScale: [
      ...STATS_SCALE_ORDER.filter((s) => byScale.has(s)).map((s) => ({ scale: s, count: byScale.get(s) })),
      ...(unknownCount > 0 ? [{ scale: -1, count: unknownCount }] : []),
    ],
    byPref: [...byPref.entries()]
      .map(([pref, count]) => ({ pref, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
    byDay: [...byDay.entries()].map(([date, count]) => ({ date, count })).sort((a, b) => (a.date < b.date ? -1 : 1)),
    strongest: inRange.reduce((best, r) => (best === null || r.maxScale > best.maxScale ? r : best), null),
  };
}
async function fetchHistory(code, pages) {
  const out = [];
  for (let i = 0; i < pages; i++) {
    const json = await fetchJson(`${P2P_HISTORY}?codes=${code}&limit=100&offset=${i * 100}`, 15e3);
    if (!Array.isArray(json) || json.length === 0) break;
    out.push(...json);
    if (json.length < 100) break;
  }
  return out;
}
export {
  AMEDAS_LATEST_URL,
  AMEDAS_MAP_URL,
  AMEDAS_TABLE_URL,
  STATS_SCALE_ORDER,
  WIND_DIRS,
  aggregateQuakeStats,
  amedasTimestamp,
  amedasValue,
  buildAmedasRows,
  fetchHistory,
  parseHistoryQuake,
};
