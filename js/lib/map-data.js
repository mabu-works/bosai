// ==========================================
// 🗺️ 地図データの取得と整形
// 都道府県・観測点・EEWポリゴン等のマスターデータを読み込み、
// 地図描画が使える形へ整える。
// ==========================================

import { fetchJson } from "./core.js";
import { isValidCoord } from "./map-geo.js";
const PREFECTURES = [
  "\u5317\u6D77\u9053",
  "\u9752\u68EE\u770C",
  "\u5CA9\u624B\u770C",
  "\u5BAE\u57CE\u770C",
  "\u79CB\u7530\u770C",
  "\u5C71\u5F62\u770C",
  "\u798F\u5CF6\u770C",
  "\u8328\u57CE\u770C",
  "\u6803\u6728\u770C",
  "\u7FA4\u99AC\u770C",
  "\u57FC\u7389\u770C",
  "\u5343\u8449\u770C",
  "\u6771\u4EAC\u90FD",
  "\u795E\u5948\u5DDD\u770C",
  "\u65B0\u6F5F\u770C",
  "\u5BCC\u5C71\u770C",
  "\u77F3\u5DDD\u770C",
  "\u798F\u4E95\u770C",
  "\u5C71\u68A8\u770C",
  "\u9577\u91CE\u770C",
  "\u5C90\u961C\u770C",
  "\u9759\u5CA1\u770C",
  "\u611B\u77E5\u770C",
  "\u4E09\u91CD\u770C",
  "\u6ECB\u8CC0\u770C",
  "\u4EAC\u90FD\u5E9C",
  "\u5927\u962A\u5E9C",
  "\u5175\u5EAB\u770C",
  "\u5948\u826F\u770C",
  "\u548C\u6B4C\u5C71\u770C",
  "\u9CE5\u53D6\u770C",
  "\u5CF6\u6839\u770C",
  "\u5CA1\u5C71\u770C",
  "\u5E83\u5CF6\u770C",
  "\u5C71\u53E3\u770C",
  "\u5FB3\u5CF6\u770C",
  "\u9999\u5DDD\u770C",
  "\u611B\u5A9B\u770C",
  "\u9AD8\u77E5\u770C",
  "\u798F\u5CA1\u770C",
  "\u4F50\u8CC0\u770C",
  "\u9577\u5D0E\u770C",
  "\u718A\u672C\u770C",
  "\u5927\u5206\u770C",
  "\u5BAE\u5D0E\u770C",
  "\u9E7F\u5150\u5CF6\u770C",
  "\u6C96\u7E04\u770C",
];
function prefCore(full) {
  if (full === "\u5317\u6D77\u9053") return full;
  return full.replace(/(県|府|都)$/, "");
}
function normalizePref(pref) {
  if (typeof pref !== "string") return null;
  const s = pref.trim();
  if (s === "") return null;
  for (const full of PREFECTURES) {
    if (s === full || s === prefCore(full)) return full;
  }
  return null;
}
const mapDataCache = /* @__PURE__ */ new Map();
function loadMapData(url) {
  if (!mapDataCache.has(url)) {
    mapDataCache.set(
      url,
      fetchJson(url, 3e4).catch(() => null),
    );
  }
  return mapDataCache.get(url);
}
const loadStations = () => loadMapData("/api/a2s/master/stations");
const loadStationPrefs = async () => normalizeStationPrefs(await loadMapData("/api/a2s/master/station-prefs"));
const loadEewPolygons = async () => normalizeEewPolygons(await loadMapData("/api/a2s/master/eew-polygons"));
const loadCoastline = () => loadMapData("/api/a2s/master/coastline");
const loadTsunamiZones = async () => normalizeTsunamiZones(await loadMapData("/api/a2s/master/tsunami-zones"));
function normalizeStationPrefs(data) {
  if (!data || typeof data !== "object") return null;
  const rec = data;
  const prefs = rec.prefs && typeof rec.prefs === "object" ? rec.prefs : rec;
  return { prefs };
}
function normalizeEewPolygons(data) {
  if (!data || typeof data !== "object") return null;
  const rec = data;
  const regions = rec.regions && typeof rec.regions === "object" ? rec.regions : rec;
  return { regions };
}
function normalizeTsunamiZones(data) {
  if (!data || typeof data !== "object") return null;
  const rec = data;
  const zones = rec.zones && typeof rec.zones === "object" ? rec.zones : rec;
  return { zones };
}
function stationCoordIndex(data) {
  const map = /* @__PURE__ */ new Map();
  for (const s of Array.isArray(data?.stations) ? data.stations : []) {
    if (s && typeof s.addr === "string" && isValidCoord(s.lat, s.lon)) {
      map.set(s.addr, { lat: s.lat, lon: s.lon });
    }
  }
  return map;
}
function resolveQuakePoints(record, coordIndex) {
  const points = [];
  let unresolved = 0;
  const byName = /* @__PURE__ */ new Map();
  for (const p of record?.points ?? []) {
    if (p.isArea || !(p.scale > 0)) continue;
    const c = coordIndex.get(p.addr);
    if (!c) {
      unresolved++;
      continue;
    }
    const prev = byName.get(p.addr);
    if (!prev || p.scale > prev.scale) {
      byName.set(p.addr, { name: p.addr, scale: p.scale, lat: c.lat, lon: c.lon });
    }
  }
  points.push(...byName.values());
  return { points, unresolved };
}
function normalizeEewAreaName(s) {
  return String(s ?? "")
    .trim()
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248));
}
function eewMatchKey(s) {
  return normalizeEewAreaName(s).replace(/地方/g, "");
}
function eewCoreName(name, prefFull) {
  const key = eewMatchKey(name);
  if (key.startsWith(prefFull)) return key.slice(prefFull.length);
  const core = prefCore(prefFull);
  if (core !== prefFull && key.startsWith(core)) return key.slice(core.length);
  return key;
}
function indexEewPolygons(data) {
  const entries = [];
  const regions = data?.regions;
  if (regions && typeof regions === "object") {
    for (const [name, rec] of Object.entries(regions)) {
      if (typeof rec?.pref !== "string" || !Array.isArray(rec?.polygons)) continue;
      const polygons = rec.polygons.filter(
        (poly) => Array.isArray(poly) && poly.every((ring) => Array.isArray(ring) && ring.length >= 4),
      );
      if (polygons.length > 0) entries.push({ name, pref: rec.pref, polygons, key: eewMatchKey(name) });
    }
  }
  const byKey = new Map(entries.map((e) => [e.key, e]));
  const byPrefCore = /* @__PURE__ */ new Map();
  const coreCounts = /* @__PURE__ */ new Map();
  for (const e of entries) {
    const inner = byPrefCore.get(e.pref) ?? /* @__PURE__ */ new Map();
    inner.set(eewCoreName(e.name, e.pref), e);
    byPrefCore.set(e.pref, inner);
    const c = eewCoreName(e.name, e.pref);
    coreCounts.set(c, (coreCounts.get(c) ?? 0) + 1);
  }
  return { entries, byKey, byPrefCore, coreCounts };
}
function prefFromAreaName(name, entries) {
  const key = eewMatchKey(name);
  for (const e of entries) {
    if (key.startsWith(e.pref) || key.startsWith(prefCore(e.pref))) return e.pref;
  }
  return null;
}
function resolveEewAreaPolygons(index, prefInput, areaName) {
  if (!index || typeof areaName !== "string" || areaName.trim() === "") return null;
  const key = eewMatchKey(areaName);
  const direct = index.byKey.get(key);
  if (direct) return direct;
  const pref = normalizePref(prefInput) ?? prefFromAreaName(areaName, index.entries);
  if (pref) {
    const inner = index.byPrefCore.get(pref);
    const hit = inner?.get(eewCoreName(areaName, pref));
    if (hit) return hit;
  } else {
    for (const e of index.entries) {
      const c = eewCoreName(e.name, e.pref);
      if (c === eewCoreName(areaName, e.pref) && index.coreCounts.get(c) === 1) return e;
    }
  }
  return null;
}
function polygonAnchor(polygons) {
  let best = null;
  for (const poly of polygons ?? []) {
    const ring = poly?.[0];
    if (Array.isArray(ring) && ring.length >= 4 && (!best || ring.length > best.length)) best = ring;
  }
  if (!best) return null;
  let lat = 0;
  let lon = 0;
  for (const [x, y] of best) {
    lon += x;
    lat += y;
  }
  return { lat: lat / best.length, lon: lon / best.length };
}
function stationCentroidForArea(areaName, prefInput, stationIndex, prefsData) {
  const pref = normalizePref(prefInput) ?? null;
  if (!pref || !stationIndex || !prefsData?.prefs) return null;
  const inPref = [];
  for (const [name, coord] of stationIndex) {
    if (prefsData.prefs[name] === pref) inPref.push({ name, ...coord });
  }
  if (inPref.length === 0) return null;
  const core = eewCoreName(areaName, pref).replace(/(北東部|北西部|南東部|南西部|北部|南部|東部|西部|中部)$/, "");
  const matched = core ? inPref.filter((s) => s.name.includes(core)) : [];
  const pool = matched.length > 0 ? matched : inPref;
  let lat = 0;
  let lon = 0;
  for (const s of pool) {
    lat += s.lat;
    lon += s.lon;
  }
  return { lat: lat / pool.length, lon: lon / pool.length };
}
function resolveEewAreaFills(eew, polygonIndex, stationIndex, prefsData) {
  const byName = /* @__PURE__ */ new Map();
  for (const a of eew?.areas ?? []) {
    if (!a || typeof a.name !== "string" || a.name === "" || !(a.scale > 0)) continue;
    const prev = byName.get(a.name);
    if (!prev || a.scale > prev.scale) byName.set(a.name, a);
  }
  const fills = [];
  const unresolved = [];
  for (const a of byName.values()) {
    const entry = polygonIndex ? resolveEewAreaPolygons(polygonIndex, a.pref, a.name) : null;
    let anchor = entry ? polygonAnchor(entry.polygons) : null;
    if (!anchor) anchor = stationCentroidForArea(a.name, a.pref, stationIndex, prefsData);
    if (!entry && !anchor) {
      unresolved.push(a.name);
      continue;
    }
    fills.push({
      name: a.name,
      pref: a.pref,
      scale: a.scale,
      scaleTo: a.scaleTo,
      openEnded: a.scaleTo === 99,
      polygons: entry ? entry.polygons : null,
      lat: anchor?.lat ?? null,
      lon: anchor?.lon ?? null,
    });
  }
  return { fills, unresolved };
}
function resolveTsunamiCoastlines(tsunami, coastlineData, zonesData) {
  const zones = coastlineData?.zones ?? {};
  const reps = zonesData?.zones ?? {};
  const areas = [];
  const unresolved = [];
  for (const a of tsunami?.areas ?? []) {
    if (!a || a.cancelled) continue;
    const lines = zones[a.name];
    const rep = reps[a.name];
    if (!Array.isArray(lines) || lines.length === 0 || !rep) {
      unresolved.push(a.name);
      continue;
    }
    areas.push({
      name: a.name,
      grade: a.grade,
      maxHeight: a.maxHeight,
      maxHeightValue: a.maxHeightValue,
      arrival: a.arrival,
      lines,
      lat: rep.lat,
      lon: rep.lon,
    });
  }
  return { areas, unresolved };
}
function resolveTsunamiZonePoints(tsunami, zonesData) {
  const reps = zonesData?.zones ?? {};
  const areas = [];
  const unresolved = [];
  for (const a of tsunami?.areas ?? []) {
    if (!a || a.cancelled) continue;
    const rep = reps[a.name];
    if (!rep) {
      unresolved.push(a.name);
      continue;
    }
    areas.push({
      name: a.name,
      grade: a.grade,
      maxHeight: a.maxHeight,
      arrival: a.arrival,
      lat: rep.lat,
      lon: rep.lon,
    });
  }
  return { areas, unresolved };
}
async function loadAndResolveQuakePoints(record) {
  const data = await loadStations();
  return resolveQuakePoints(record, stationCoordIndex(data));
}
async function loadAndResolveEewFills(eew) {
  const [polys, coords, prefs] = await Promise.all([loadEewPolygons(), loadStations(), loadStationPrefs()]);
  return resolveEewAreaFills(eew, indexEewPolygons(polys), stationCoordIndex(coords), prefs);
}
async function loadAndResolveTsunamiCoast(tsunami) {
  const [coast, zones] = await Promise.all([loadCoastline(), loadTsunamiZones()]);
  return resolveTsunamiCoastlines(tsunami, coast, zones);
}
async function loadAndResolveTsunamiPoints(tsunami) {
  const zones = await loadTsunamiZones();
  return resolveTsunamiZonePoints(tsunami, zones);
}
export {
  PREFECTURES,
  eewCoreName,
  eewMatchKey,
  indexEewPolygons,
  loadAndResolveEewFills,
  loadAndResolveQuakePoints,
  loadAndResolveTsunamiCoast,
  loadAndResolveTsunamiPoints,
  loadCoastline,
  loadEewPolygons,
  loadMapData,
  loadStationPrefs,
  loadStations,
  loadTsunamiZones,
  normalizeEewAreaName,
  normalizeEewPolygons,
  normalizePref,
  normalizeStationPrefs,
  normalizeTsunamiZones,
  polygonAnchor,
  prefCore,
  prefFromAreaName,
  resolveEewAreaFills,
  resolveEewAreaPolygons,
  resolveQuakePoints,
  resolveTsunamiCoastlines,
  resolveTsunamiZonePoints,
  stationCentroidForArea,
  stationCoordIndex,
};
