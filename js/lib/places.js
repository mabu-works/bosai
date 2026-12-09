// ==========================================
// 📍 登録地点
// 地点の保存・読み込みと、ジオコーディング、実測・予報震度の
// 照合用データの整形を担う。
// ==========================================

import { GEOCODING_URL, numOrNull } from "./core.js";
const PLACES_STORAGE_KEY = "bosai-places";
function normalizePlace(v) {
  if (!v || typeof v !== "object") return null;
  const rec = v;
  const name = String(rec.name ?? "").trim();
  const lat = numOrNull(rec.lat);
  const lon = numOrNull(rec.lon);
  if (!name || lat === null || lon === null) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return {
    name,
    lat,
    lon,
    // 🏙️ city は実測震度の照合に、pref と area はEEW予報の照合に使う
    city: String(rec.city ?? "").trim(),
    pref: String(rec.pref ?? "").trim(),
    area: String(rec.area ?? "").trim(),
  };
}
function parsePlaces(json) {
  let data = json;
  if (typeof json === "string") {
    try {
      data = JSON.parse(json);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(data)) return [];
  const out = [];
  for (const v of data) {
    const p = normalizePlace(v);
    if (p) out.push(p);
  }
  return out;
}
function loadPlaces() {
  try {
    return parsePlaces(localStorage.getItem(PLACES_STORAGE_KEY) ?? "[]");
  } catch {
    return [];
  }
}
function savePlaces(places) {
  try {
    localStorage.setItem(PLACES_STORAGE_KEY, JSON.stringify(parsePlaces(places)));
    return true;
  } catch {
    return false;
  }
}
function buildGeocodingUrl(query) {
  const q = String(query ?? "").trim();
  return `${GEOCODING_URL}?name=${encodeURIComponent(q)}&count=8&language=ja&format=json&countryCode=JP`;
}
function parseGeocodingResults(data) {
  const results = Array.isArray(data?.results) ? data.results : [];
  return results
    .map((r) => {
      const lat = numOrNull(r?.latitude);
      const lon = numOrNull(r?.longitude);
      if (lat === null || lon === null) return null;
      const admin1 = String(r?.admin1 ?? "");
      const admin2 = String(r?.admin2 ?? "");
      const name = String(r?.name ?? "");
      return {
        name: name || admin2 || admin1,
        lat,
        lon,
        city: admin2 || name,
        pref: admin1,
        area: "",
        label: [admin1, admin2, name].filter(Boolean).join(" "),
      };
    })
    .filter((r) => r !== null);
}
function localMeasuredScale(quake, place) {
  if (!quake || !place || !place.city) return null;
  let best = null;
  for (const p of quake.points ?? []) {
    if (p.isArea || p.scale < 0) continue;
    if (p.addr && p.addr.startsWith(place.city)) {
      if (best === null || p.scale > best) best = p.scale;
    }
  }
  return best;
}
function eewLocalForecasts(eew, placesList) {
  if (!eew || !Array.isArray(eew.areas)) return [];
  const out = [];
  for (const place of placesList ?? []) {
    const pref = String(place?.pref ?? "").trim();
    const areaName = String(place?.area ?? "").trim();
    let matched = areaName ? (eew.areas.find((a) => a.name === areaName) ?? null) : null;
    if (!matched && pref) {
      const inPref = eew.areas.filter((a) => a.pref === pref);
      if (inPref.length === 1) matched = inPref[0];
      else if (inPref.length > 1) matched = inPref.reduce((best, a) => (a.scale > best.scale ? a : best), inPref[0]);
    }
    if (matched && matched.scale >= 0) {
      out.push({ place: String(place.name ?? ""), scale: matched.scale, areaName: matched.name, pref: matched.pref });
    }
  }
  return out;
}
export {
  PLACES_STORAGE_KEY,
  buildGeocodingUrl,
  eewLocalForecasts,
  loadPlaces,
  localMeasuredScale,
  normalizePlace,
  parseGeocodingResults,
  parsePlaces,
  savePlaces,
};
