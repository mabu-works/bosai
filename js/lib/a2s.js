import { A2S_BASE_URL } from "./config.js";
import { GRADE_RANK, HYPOCENTER_NEAR_KM, haversineKm, numOrNull, parseJstTime } from "./core.js";
function parseA2sConfig(rawUrl) {
  const baseUrl = String(rawUrl ?? "")
    .trim()
    .replace(/\/+$/, "");
  if (!baseUrl) return { enabled: false, baseUrl: "" };
  if (baseUrl.startsWith("/")) return { enabled: true, baseUrl };
  let parsed = null;
  try {
    parsed = new URL(baseUrl);
  } catch {
    parsed = null;
  }
  if (!parsed || (parsed.protocol !== "http:" && parsed.protocol !== "https:")) {
    return { enabled: false, baseUrl: "" };
  }
  return { enabled: true, baseUrl };
}
function loadA2sConfig() {
  return parseA2sConfig(A2S_BASE_URL);
}
function a2sEventsUrl(config, since = null, opts = {}) {
  const limit =
    typeof opts?.limit === "number" && Number.isFinite(opts.limit) && opts.limit > 0 ? Math.trunc(opts.limit) : 50;
  let url = `${config.baseUrl}/events?limit=${limit}`;
  if (opts?.kind) url += `&kind=${encodeURIComponent(String(opts.kind))}`;
  if (since) url += `&since=${encodeURIComponent(String(since))}`;
  return url;
}
function a2sStreamUrl(config) {
  return `${config.baseUrl}/stream`;
}
const A2S_EVENT_KINDS = [
  "quake",
  "eew",
  "tsunami",
  "warning",
  "typhoon",
  "flood",
  "sediment",
  "tornado",
  "record-rain",
  "linear-rain",
  "volcano",
  "river",
  "dam",
  "heat",
  "evacuation",
  "quake-advisory",
  "weather-info",
  "power-outage",
  "telecom-outage",
  "tide",
  "lightning",
  "fdma-report",
  "marine-warning",
  "marine-forecast",
  "forecast",
  "outlook",
  "road-closure",
];
function isA2sEvent(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const ev = v;
  if (typeof ev.key !== "string" || ev.key === "") return false;
  if (ev.kind === "quake") {
    return (
      typeof ev.time === "string" &&
      typeof ev.hypocenter === "string" &&
      typeof ev.maxScale === "number" &&
      Array.isArray(ev.points) &&
      Array.isArray(ev.prefScales)
    );
  }
  if (ev.kind === "eew") {
    return (
      typeof ev.originTime === "string" &&
      typeof ev.estScale === "number" &&
      typeof ev.isWarn === "boolean" &&
      typeof ev.cancel === "boolean"
    );
  }
  if (ev.kind === "tsunami") {
    return typeof ev.grade === "string" && Array.isArray(ev.areas);
  }
  if (ev.kind === "warning") {
    return Array.isArray(ev.warnings) && typeof ev.maxSeverity === "number";
  }
  if (ev.kind === "typhoon") {
    return typeof ev.time === "string";
  }
  if (ev.kind === "flood") {
    return typeof ev.severity === "number" && typeof ev.reportDatetime === "string" && typeof ev.river === "string";
  }
  if (ev.kind === "sediment") {
    return typeof ev.prefName === "string" && typeof ev.cityName === "string" && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "tornado") {
    return Array.isArray(ev.areas) && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "record-rain") {
    return typeof ev.office === "string" && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "linear-rain") {
    return typeof ev.title === "string" && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "volcano") {
    return (
      typeof ev.volcanoName === "string" && typeof ev.category === "string" && typeof ev.reportDatetime === "string"
    );
  }
  if (ev.kind === "river") {
    return typeof ev.stationCode === "string" && typeof ev.levelState === "string" && typeof ev.observedAt === "string";
  }
  if (ev.kind === "dam") {
    return typeof ev.damCode === "string" && typeof ev.observedAt === "string" && typeof ev.discharging === "boolean";
  }
  if (ev.kind === "heat") {
    return typeof ev.areaName === "string" && typeof ev.level === "number" && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "evacuation") {
    return (
      typeof ev.prefName === "string" &&
      typeof ev.cityName === "string" &&
      Array.isArray(ev.districts) &&
      typeof ev.official === "boolean"
    );
  }
  if (ev.kind === "quake-advisory") {
    return typeof ev.category === "string" && typeof ev.title === "string" && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "weather-info") {
    return (
      typeof ev.title === "string" &&
      typeof ev.category === "string" &&
      Array.isArray(ev.areas) &&
      typeof ev.reportDatetime === "string"
    );
  }
  if (ev.kind === "power-outage") {
    return (
      typeof ev.utilityName === "string" &&
      typeof ev.prefName === "string" &&
      Array.isArray(ev.municipalities) &&
      (ev.status === "ongoing" || ev.status === "recovered")
    );
  }
  if (ev.kind === "telecom-outage") {
    return (
      (ev.carrier === "docomo" || ev.carrier === "rakuten" || ev.carrier === "softbank") &&
      typeof ev.carrierName === "string" &&
      Array.isArray(ev.areas) &&
      (ev.status === "degraded" || ev.status === "down" || ev.status === "recovered")
    );
  }
  if (ev.kind === "tide") {
    return (
      typeof ev.stationCode === "string" &&
      typeof ev.stationName === "string" &&
      typeof ev.observedAt === "string" &&
      typeof ev.levelCm === "number"
    );
  }
  if (ev.kind === "lightning") {
    return (
      typeof ev.prefCode === "string" &&
      typeof ev.prefName === "string" &&
      typeof ev.maxLevel === "number" &&
      Array.isArray(ev.municipalities) &&
      typeof ev.released === "boolean"
    );
  }
  if (ev.kind === "fdma-report") {
    const damage = typeof ev.damage === "object" && ev.damage !== null ? ev.damage : null;
    return (
      typeof ev.stem === "string" &&
      typeof ev.title === "string" &&
      typeof ev.reportNo === "number" &&
      typeof ev.publishedAt === "string" &&
      damage !== null &&
      Array.isArray(damage.prefectures) &&
      typeof damage.total === "object" &&
      damage.total !== null &&
      Array.isArray(ev.hq)
    );
  }
  if (ev.kind === "marine-warning") {
    return (
      typeof ev.category === "string" &&
      typeof ev.title === "string" &&
      Array.isArray(ev.warnings) &&
      typeof ev.reportDatetime === "string"
    );
  }
  if (ev.kind === "marine-forecast") {
    return typeof ev.title === "string" && Array.isArray(ev.warnings) && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "forecast") {
    return typeof ev.category === "string" && typeof ev.title === "string" && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "outlook") {
    return typeof ev.category === "string" && typeof ev.title === "string" && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "road-closure") {
    return (
      typeof ev.roadName === "string" &&
      typeof ev.section === "string" &&
      typeof ev.title === "string" &&
      typeof ev.time === "string" &&
      (ev.status === "active" || ev.status === "lifted")
    );
  }
  return false;
}
const QUAKE_TYPE_RANK = { DetailScale: 4, ScaleAndDestination: 3, Foreign: 3, Destination: 2, ScalePrompt: 1 };
function parseQuakeLg(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw;
  const maxLgInt = numOrNull(o.maxLgInt);
  if (maxLgInt === null) return null;
  return {
    maxLgInt,
    category: numOrNull(o.category),
    areas: (Array.isArray(o.areas) ? o.areas : [])
      .map((a) => ({ pref: String(a?.pref ?? ""), name: String(a?.name ?? ""), maxLgInt: numOrNull(a?.maxLgInt) ?? 0 }))
      .filter((a) => a.name && a.maxLgInt > 0),
    stations: (Array.isArray(o.stations) ? o.stations : [])
      .map((s) => ({ name: String(s?.name ?? ""), lgInt: numOrNull(s?.lgInt) ?? 0 }))
      .filter((s) => s.name && s.lgInt > 0),
  };
}
function a2sQuakeToRecord(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "quake") return null;
  const rawPoints = Array.isArray(ev.points) ? ev.points : [];
  let points = rawPoints
    .map((p) => ({
      pref: String(p?.pref ?? ""),
      addr: String(p?.name ?? p?.addr ?? ""),
      isArea: Boolean(p?.isArea),
      scale: numOrNull(p?.scale) ?? -1,
    }))
    .filter((p) => p.addr || p.pref);
  if (points.length === 0 && Array.isArray(ev.prefScales)) {
    points = ev.prefScales
      .map((p) => ({
        pref: String(p?.pref ?? ""),
        addr: String(p?.pref ?? ""),
        isArea: true,
        scale: numOrNull(p?.scale) ?? -1,
      }))
      .filter((p) => p.addr);
  }
  const mag = numOrNull(ev.magnitude);
  const depth = numOrNull(ev.depthKm);
  const lat = numOrNull(ev.lat);
  const lon = numOrNull(ev.lon);
  const issueType = String(ev.issueType ?? "");
  const rawName = String(ev.hypocenter ?? "").trim();
  const name = rawName === "\u4E0D\u660E" ? "" : rawName;
  return {
    // 📌 The primary telegram id doubles as the detail-page lookup id.
    id: String(ev.telegramId ?? "") || ev.key,
    a2sKey: ev.key,
    time: String(ev.time ?? ""),
    issueTime: String(ev.announcedTime ?? ev.time ?? ""),
    issueType,
    typeRank: QUAKE_TYPE_RANK[issueType] ?? 0,
    hypocenter: name || null,
    magnitude: mag !== null && mag >= 0 ? mag : null,
    depthKm: depth !== null && depth >= 0 ? depth : null,
    maxScale: numOrNull(ev.maxScale) ?? -1,
    tsunamiKind: String(ev.tsunamiKind ?? "Unknown"),
    tsunamiText: typeof ev.tsunamiText === "string" ? ev.tsunamiText : null,
    foreign: Boolean(ev.foreign),
    lat: lat !== null && lat >= -90 && lat <= 90 ? lat : null,
    lon: lon !== null && lon >= -180 && lon <= 180 ? lon : null,
    points,
    lg: parseQuakeLg(ev.lg),
    source: "a2s",
    // 📡 Contributing routes for attribution: the upstream
    // sources[] when present, else the single source route.
    sources: Array.isArray(ev.sources)
      ? ev.sources.map((s) => String(s)).filter(Boolean)
      : typeof ev.source === "string" && ev.source
        ? [ev.source]
        : [],
  };
}
function maxObservedPoint(points) {
  if (!Array.isArray(points)) return null;
  const valid = points.filter((p) => p.scale >= 0 && (p.addr || p.pref));
  const stations = valid.filter((p) => !p.isArea);
  const pool = stations.length ? stations : valid;
  if (!pool.length) return null;
  const max = Math.max(...pool.map((p) => p.scale));
  const tops = pool.filter((p) => p.scale === max);
  return { scale: max, addr: tops[0].addr || tops[0].pref, count: tops.length, isArea: !stations.length };
}
function mergeQuakeGroup(records) {
  const sorted = [...records].sort(
    (a, b) => b.typeRank - a.typeRank || (a.issueTime < b.issueTime ? 1 : a.issueTime > b.issueTime ? -1 : 0),
  );
  const pick = (fn) => {
    for (const r of sorted) {
      const v = fn(r);
      if (v !== null && v !== void 0) return v;
    }
    return null;
  };
  const primary = sorted[0];
  const pointMap = /* @__PURE__ */ new Map();
  for (const r of records) {
    for (const p of r.points ?? []) {
      const key = `${p.pref}|${p.addr}|${p.isArea ? 1 : 0}`;
      const prev = pointMap.get(key);
      if (!prev || p.scale > prev.scale) pointMap.set(key, { ...p });
    }
  }
  const points = [...pointMap.values()];
  return {
    id: primary.id,
    ids: records.map((r) => r.id).filter(Boolean),
    a2sKey: pick((r) => r.a2sKey),
    time: primary.time,
    // 🕐 Announcement time of the primary report (announcedTime upstream),
    // shown on the detail page alongside the origin time.
    issueTime: pick((r) => (r.issueTime ? r.issueTime : null)) ?? primary.time,
    types: [...new Set(records.map((r) => r.issueType).filter(Boolean))],
    hasDetail: records.some((r) => r.issueType === "DetailScale"),
    hypocenter: pick((r) => r.hypocenter) ?? "\u4E0D\u660E",
    magnitude: pick((r) => r.magnitude),
    depthKm: pick((r) => r.depthKm),
    maxScale: pick((r) => (r.maxScale >= 0 ? r.maxScale : null)) ?? -1,
    tsunamiKind:
      pick((r) => (r.tsunamiKind !== "Checking" && r.tsunamiKind !== "Unknown" ? r.tsunamiKind : null)) ??
      primary.tsunamiKind,
    tsunamiText: pick((r) => r.tsunamiText),
    foreign: records.some((r) => r.foreign),
    lat: pick((r) => r.lat),
    lon: pick((r) => r.lon),
    points,
    // 📳 Sticky like the hub's store: a follow-up without the LPGM
    // block must not erase an observation already obtained.
    lg: pick((r) => r.lg),
    maxPoint: maxObservedPoint(points),
    // 📡 Union of contributing routes (first-seen order).
    sources: [...new Set(records.flatMap((r) => r.sources ?? []))],
  };
}
function mergeQuakeRecords(records, limit = 10) {
  const groups = /* @__PURE__ */ new Map();
  for (const rec of Array.isArray(records) ? records : []) {
    if (!rec) continue;
    const key = rec.time ? `${rec.time}|${rec.hypocenter ?? ""}` : `id:${rec.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(rec);
  }
  for (const [key, recs] of [...groups]) {
    if (!key.endsWith("|")) continue;
    const time = key.slice(0, -1);
    const named = [...groups.keys()].filter((k) => k.startsWith(`${time}|`) && !k.endsWith("|"));
    if (named.length === 1) {
      groups.get(named[0]).push(...recs);
      groups.delete(key);
    }
  }
  const groupList = [...groups.values()];
  const times = groupList.map((recs) => recs[0]?.time ?? "");
  let mergedAny = true;
  while (mergedAny) {
    mergedAny = false;
    outer: for (let i = 0; i < groupList.length; i++) {
      for (let j = i + 1; j < groupList.length; j++) {
        if (!times[i] || times[i] !== times[j]) continue;
        const near = groupList[i].some((a) => {
          if (a.lat === null || a.lon === null) return false;
          const { lat, lon } = a;
          return groupList[j].some(
            (b) => b.lat !== null && b.lon !== null && haversineKm(lat, lon, b.lat, b.lon) <= HYPOCENTER_NEAR_KM,
          );
        });
        if (near) {
          groupList[i].push(...groupList[j]);
          groupList.splice(j, 1);
          times.splice(j, 1);
          mergedAny = true;
          break outer;
        }
      }
    }
  }
  return groupList.map(mergeQuakeGroup).slice(0, limit);
}
function roundedCoordKey(lat, lon) {
  if (lat === null || lat === void 0 || lon === null || lon === void 0) return "";
  return `@${lat.toFixed(1)},${lon.toFixed(1)}`;
}
function eewIdentityKey(originTime, hypocenter, lat, lon, cancel) {
  const coordKey = roundedCoordKey(lat, lon);
  const base = coordKey ? `eew-${originTime}${coordKey}` : `eew-${originTime}-${hypocenter}`;
  return base + (cancel ? "-cancel" : "");
}
function a2sEewToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "eew") return null;
  const arrivalByPref = /* @__PURE__ */ new Map();
  for (const a of Array.isArray(ev.areaArrivals) ? ev.areaArrivals : []) {
    const pref = String(a?.pref ?? "");
    const at = typeof a?.arrivalTime === "string" ? a.arrivalTime : "";
    if (pref && at && !arrivalByPref.has(pref)) {
      arrivalByPref.set(pref, at.length >= 16 ? at.slice(11, 16) : at);
    }
  }
  const areas = (Array.isArray(ev.areaScales) ? ev.areaScales : []).map((a) => {
    const pref = String(a?.pref ?? "");
    return {
      pref,
      name: String(a?.name ?? pref),
      scale: numOrNull(a?.scale) ?? -1,
      scaleTo: numOrNull(a?.scaleTo) ?? -1,
      lgFrom: numOrNull(a?.lgFrom),
      lgTo: numOrNull(a?.lgTo),
      arrival: arrivalByPref.get(pref) ?? null,
    };
  });
  const prefs = [];
  for (const p of Array.isArray(ev.prefs) ? ev.prefs : []) {
    const pref = String(p ?? "");
    if (pref && !prefs.includes(pref)) prefs.push(pref);
  }
  if (prefs.length === 0) {
    for (const a of areas) if (a.pref && !prefs.includes(a.pref)) prefs.push(a.pref);
  }
  const mag = numOrNull(ev.estMagnitude);
  const depth = numOrNull(ev.depthKm);
  const lat = numOrNull(ev.lat);
  const lon = numOrNull(ev.lon);
  const originTime = String(ev.originTime ?? "");
  const hypocenter = String(ev.hypocenter ?? "\u4E0D\u660E");
  const cancel = Boolean(ev.cancel);
  const lgRaw = typeof ev.lgForecast === "object" && ev.lgForecast !== null ? ev.lgForecast : null;
  const lgFrom = lgRaw ? numOrNull(lgRaw.from) : null;
  const lgForecast = lgFrom !== null ? { from: lgFrom, to: numOrNull(lgRaw?.to) } : null;
  return {
    originTime,
    issueTime: String(ev.time ?? ""),
    cancel,
    isFinal: Boolean(ev.isFinal),
    isWarn: Boolean(ev.isWarn),
    serial: numOrNull(ev.serial),
    eventId: ev.eventId !== null && ev.eventId !== void 0 && ev.eventId !== "" ? String(ev.eventId) : null,
    isAssumption: Boolean(ev.isAssumption),
    hypocenter,
    estScale: numOrNull(ev.estScale) ?? -1,
    estDepthKm: depth !== null && depth >= 0 ? depth : null,
    estMagnitude: mag !== null && mag >= 0 ? mag : null,
    prefs,
    areas,
    lgForecast,
    lat: lat !== null && lat >= -90 && lat <= 90 ? lat : null,
    lon: lon !== null && lon >= -180 && lon <= 180 ? lon : null,
    key: eewIdentityKey(originTime, hypocenter, lat, lon, cancel),
    source: "a2s",
  };
}
function compareTimeStr(a, b) {
  const da = parseJstTime(a);
  const db = parseJstTime(b);
  if (da && db) return da.getTime() - db.getTime();
  if (da) return 1;
  if (db) return -1;
  return a < b ? -1 : a > b ? 1 : 0;
}
function mergeEewValue(current, candidate) {
  if (!candidate) return current ?? null;
  if (!current) return candidate;
  const cmp = compareTimeStr(candidate.issueTime ?? "", current.issueTime ?? "");
  if (cmp > 0) return candidate;
  if (cmp < 0) return current;
  if (candidate.key === current.key && candidate.isWarn && !current.isWarn) return candidate;
  if (current.key === candidate.key && current.isWarn && !candidate.isWarn) return current;
  return candidate;
}
function toHalfWidthLabelText(s) {
  return s.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/　/g, " ");
}
function a2sTsunamiToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "tsunami") return null;
  const cancelled = Boolean(ev.cancelled);
  const areas = (Array.isArray(ev.areas) ? ev.areas : []).map((a) => {
    const at = typeof a?.arrivalLabel === "string" ? a.arrivalLabel : null;
    return {
      name: String(a?.name ?? ""),
      grade: String(a?.grade ?? ""),
      cancelled,
      maxHeight: typeof a?.maxHeightLabel === "string" ? toHalfWidthLabelText(a.maxHeightLabel) : null,
      maxHeightValue: numOrNull(a?.maxHeightValue),
      arrival: at ? (at.length >= 16 ? at.slice(11, 16) : at) : null,
    };
  });
  let grade = String(ev.grade ?? "Unknown");
  if (!(grade in GRADE_RANK) && grade !== "Unknown") {
    grade = "Unknown";
    for (const a of areas) {
      if (!a.cancelled && (GRADE_RANK[a.grade] ?? 0) > (GRADE_RANK[grade] ?? 0)) grade = a.grade;
    }
  }
  const observations = (Array.isArray(ev.observations) ? ev.observations : [])
    .map((o) => {
      const at = typeof o?.observedAt === "string" ? o.observedAt : "";
      return {
        station: String(o?.station ?? ""),
        observedAt: at.length >= 16 ? at.slice(11, 16) : at,
        height: numOrNull(o?.height),
        heightLabel: typeof o?.heightLabel === "string" ? toHalfWidthLabelText(o.heightLabel) : "",
        offshore: Boolean(o?.offshore),
      };
    })
    .filter((o) => o.station);
  return { time: String(ev.time ?? ""), cancelled, grade, areas, observations, source: "a2s" };
}
function mergeTsunamiValue(current, candidate) {
  if (!candidate) return current ?? null;
  if (!current) return candidate;
  return compareTimeStr(candidate.time ?? "", current.time ?? "") > 0 ? candidate : current;
}
function a2sWarningToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "warning") return null;
  return {
    key: ev.key,
    prefName: String(ev.prefName ?? ""),
    areaName: String(ev.areaName ?? ""),
    headline: String(ev.headline ?? ""),
    reportDatetime: String(ev.reportDatetime ?? ev.time ?? ""),
    updatedAt: String(ev.updatedAt ?? ""),
    maxSeverity: numOrNull(ev.maxSeverity) ?? 0,
    released: Boolean(ev.released),
    warnings: (Array.isArray(ev.warnings) ? ev.warnings : []).map((w) => ({
      code: String(w?.code ?? ""),
      name: String(w?.name ?? ""),
      status: String(w?.status ?? ""),
      severity: numOrNull(w?.severity) ?? 0,
    })),
    source: "a2s",
  };
}
function a2sTyphoonToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "typhoon") return null;
  return {
    key: ev.key,
    number: numOrNull(ev.number),
    name: String(ev.name ?? ""),
    englishName: String(ev.englishName ?? ""),
    time: String(ev.time ?? ""),
    lines: (Array.isArray(ev.lines) ? ev.lines : []).map((l) => String(l ?? "")),
    source: "a2s",
  };
}
function a2sFloodToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "flood") return null;
  const rivers = (Array.isArray(ev.rivers) ? ev.rivers : []).map((r) => String(r ?? "")).filter(Boolean);
  const river = String(ev.river ?? "");
  return {
    key: ev.key,
    office: String(ev.office ?? ""),
    river,
    rivers: rivers.length > 0 ? rivers : river ? [river] : [],
    area: String(ev.area ?? ""),
    category: String(ev.category ?? ""),
    severity: numOrNull(ev.severity) ?? 0,
    cancelled: Boolean(ev.cancelled),
    reportDatetime: String(ev.reportDatetime ?? ""),
    title: String(ev.title ?? ""),
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    stations: (Array.isArray(ev.stations) ? ev.stations : []).map((s) => ({
      name: String(s?.name ?? ""),
      waterLevel: typeof s?.waterLevel === "string" ? s.waterLevel : null,
      condition: typeof s?.condition === "string" ? s.condition : null,
    })),
    source: "a2s",
  };
}
function a2sSedimentToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "sediment") return null;
  return {
    key: ev.key,
    prefName: String(ev.prefName ?? ""),
    cityName: String(ev.cityName ?? ""),
    cityCode: String(ev.cityCode ?? ""),
    reportDatetime: String(ev.reportDatetime ?? ""),
    headline: String(ev.headline ?? ""),
    source: "a2s",
  };
}
function a2sTornadoToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "tornado") return null;
  return {
    key: ev.key,
    office: String(ev.office ?? ""),
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    reportDatetime: String(ev.reportDatetime ?? ""),
    validUntil: typeof ev.validUntil === "string" && ev.validUntil ? ev.validUntil : null,
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    witnessed: Boolean(ev.witnessed),
    source: "a2s",
  };
}
function a2sRecordRainToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "record-rain") return null;
  const rainfallType = ev.rainfallType === "observed" || ev.rainfallType === "analysis" ? ev.rainfallType : null;
  return {
    key: ev.key,
    office: String(ev.office ?? ""),
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    station: typeof ev.station === "string" && ev.station ? ev.station : null,
    rainfallMm: numOrNull(ev.rainfallMm),
    rainfallLabel: typeof ev.rainfallLabel === "string" && ev.rainfallLabel ? ev.rainfallLabel : null,
    rainfallType,
    reportDatetime: String(ev.reportDatetime ?? ""),
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    source: "a2s",
  };
}
function a2sLinearRainToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "linear-rain") return null;
  return {
    key: ev.key,
    office: String(ev.office ?? ""),
    title: String(ev.title ?? ""),
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    reportDatetime: String(ev.reportDatetime ?? ""),
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    source: "a2s",
  };
}
function a2sVolcanoToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "volcano") return null;
  const lat = numOrNull(ev.lat);
  const lon = numOrNull(ev.lon);
  return {
    key: ev.key,
    volcanoName: String(ev.volcanoName ?? ""),
    category: String(ev.category ?? ""),
    level: numOrNull(ev.level),
    levelName: typeof ev.levelName === "string" && ev.levelName ? ev.levelName : null,
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    reportDatetime: String(ev.reportDatetime ?? ""),
    title: String(ev.title ?? ""),
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    lat: lat !== null && lat >= -90 && lat <= 90 ? lat : null,
    lon: lon !== null && lon >= -180 && lon <= 180 ? lon : null,
    source: "a2s",
  };
}
function a2sRiverToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "river") return null;
  const t = typeof ev.thresholds === "object" && ev.thresholds !== null ? ev.thresholds : {};
  return {
    key: ev.key,
    metric: ev.metric === "rain" ? "rain" : "level",
    stationCode: String(ev.stationCode ?? ""),
    stationName: String(ev.stationName ?? ""),
    riverName: String(ev.riverName ?? ""),
    systemName: String(ev.systemName ?? ""),
    value: numOrNull(ev.value),
    rain10m: numOrNull(ev.rain10m),
    observedAt: String(ev.observedAt ?? ""),
    levelState: String(ev.levelState ?? ""),
    stateSeverity: numOrNull(ev.stateSeverity) ?? 0,
    thresholds: {
      standby: numOrNull(t.standby),
      caution: numOrNull(t.caution),
      refuge: numOrNull(t.refuge),
      danger: numOrNull(t.danger),
      flood: numOrNull(t.flood),
    },
    source: "a2s",
  };
}
function a2sDamToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "dam") return null;
  return {
    key: ev.key,
    damCode: String(ev.damCode ?? ""),
    name: String(ev.name ?? ""),
    riverName: String(ev.riverName ?? ""),
    systemName: String(ev.systemName ?? ""),
    storageLevel: numOrNull(ev.storageLevel),
    storageRate: numOrNull(ev.storageRate),
    inflow: numOrNull(ev.inflow),
    outflow: numOrNull(ev.outflow),
    discharging: Boolean(ev.discharging),
    observedAt: String(ev.observedAt ?? ""),
    source: "a2s",
  };
}
function a2sHeatToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "heat") return null;
  const target = (v) => {
    const o = typeof v === "object" && v !== null ? v : {};
    return { date: String(o.date ?? ""), flag: numOrNull(o.flag) ?? 0 };
  };
  return {
    key: ev.key,
    areaCode: String(ev.areaCode ?? ""),
    areaName: String(ev.areaName ?? ""),
    prefName: String(ev.prefName ?? ""),
    level: numOrNull(ev.level) ?? 0,
    levelName: String(ev.levelName ?? ""),
    target1: target(ev.target1),
    target2: target(ev.target2),
    maxWbgt: numOrNull(ev.maxWbgt),
    maxWbgtStation: typeof ev.maxWbgtStation === "string" && ev.maxWbgtStation ? ev.maxWbgtStation : null,
    stations: (Array.isArray(ev.stations) ? ev.stations : [])
      .map((s) => ({ name: String(s?.name ?? ""), wbgt: numOrNull(s?.wbgt) ?? 0 }))
      .filter((s) => s.name),
    reportDatetime: String(ev.reportDatetime ?? ""),
    source: "a2s",
  };
}
function a2sEvacuationToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "evacuation") return null;
  return {
    key: ev.key,
    prefCode: String(ev.prefCode ?? ""),
    prefName: String(ev.prefName ?? ""),
    cityCode: String(ev.cityCode ?? ""),
    cityName: String(ev.cityName ?? ""),
    status: ev.status === "lifted" ? "lifted" : "issued",
    maxLevel: numOrNull(ev.maxLevel),
    headline: String(ev.headline ?? ""),
    announcedAt: typeof ev.announcedAt === "string" && ev.announcedAt ? ev.announcedAt : null,
    time: String(ev.time ?? ""),
    districts: (Array.isArray(ev.districts) ? ev.districts : []).map((d) => ({
      name: String(d?.name ?? ""),
      category: String(d?.category ?? ""),
      level: numOrNull(d?.level),
      status: d?.status === "lifted" ? "lifted" : "issued",
      issuedAt: typeof d?.issuedAt === "string" && d.issuedAt ? d.issuedAt : null,
      households: numOrNull(d?.households),
      people: numOrNull(d?.people),
    })),
    totalHouseholds: numOrNull(ev.totalHouseholds),
    totalPeople: numOrNull(ev.totalPeople),
    official: Boolean(ev.official),
    sourceUrl: String(ev.sourceUrl ?? ""),
    source: "a2s",
  };
}
function a2sQuakeAdvisoryToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "quake-advisory") return null;
  return {
    key: ev.key,
    category: String(ev.category ?? ""),
    keyword: typeof ev.keyword === "string" && ev.keyword ? ev.keyword : null,
    office: String(ev.office ?? ""),
    title: String(ev.title ?? ""),
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    reportDatetime: String(ev.reportDatetime ?? ""),
    source: "a2s",
  };
}
function a2sWeatherInfoToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "weather-info") return null;
  return {
    key: ev.key,
    office: String(ev.office ?? ""),
    title: String(ev.title ?? ""),
    category: String(ev.category ?? ""),
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    reportDatetime: String(ev.reportDatetime ?? ""),
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    source: "a2s",
  };
}
function a2sPowerOutageToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "power-outage") return null;
  const district = (d) => ({
    name: String(d?.name ?? ""),
    households: numOrNull(d?.households),
    householdsLabel: typeof d?.householdsLabel === "string" ? d.householdsLabel : "",
    lessThan: Boolean(d?.lessThan),
  });
  return {
    key: ev.key,
    utilityId: String(ev.utilityId ?? ""),
    utilityName: String(ev.utilityName ?? ""),
    prefCode: String(ev.prefCode ?? ""),
    prefName: String(ev.prefName ?? ""),
    status: ev.status === "recovered" ? "recovered" : "ongoing",
    municipalities: (Array.isArray(ev.municipalities) ? ev.municipalities : [])
      .map((m) => ({
        name: String(m?.name ?? ""),
        households: numOrNull(m?.households),
        householdsLabel: typeof m?.householdsLabel === "string" ? m.householdsLabel : "",
        lessThan: Boolean(m?.lessThan),
        districts: (Array.isArray(m?.districts) ? m.districts : []).map(district).filter((d) => d.name),
      }))
      .filter((m) => m.name),
    totalHouseholds: numOrNull(ev.totalHouseholds),
    totalHouseholdsLabel: typeof ev.totalHouseholdsLabel === "string" ? ev.totalHouseholdsLabel : "",
    reportedAt: typeof ev.reportedAt === "string" && ev.reportedAt ? ev.reportedAt : null,
    transition: typeof ev.transition === "string" && ev.transition ? ev.transition : null,
    sourceUrl: String(ev.sourceUrl ?? ""),
    source: "a2s",
  };
}
function a2sTelecomOutageToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "telecom-outage") return null;
  const nullableTime = (v) => (typeof v === "string" && v ? v : null);
  return {
    key: ev.key,
    carrier: String(ev.carrier ?? ""),
    carrierName: String(ev.carrierName ?? ""),
    status: ev.status === "down" ? "down" : ev.status === "recovered" ? "recovered" : "degraded",
    areas: (Array.isArray(ev.areas) ? ev.areas : [])
      .map((a) => ({
        name: String(a?.name ?? ""),
        status: a?.status === "down" ? "down" : a?.status === "degraded" ? "degraded" : null,
      }))
      .filter((a) => a.name),
    startedAt: nullableTime(ev.startedAt),
    endedAt: nullableTime(ev.endedAt),
    detail: String(ev.detail ?? ""),
    reportedAt: nullableTime(ev.reportedAt),
    time: String(ev.time ?? ""),
    sourceUrl: String(ev.sourceUrl ?? ""),
    source: "a2s",
  };
}
function marineWarningEntries(raw) {
  return (Array.isArray(raw) ? raw : [])
    .map((w) => ({
      name: String(w?.name ?? ""),
      code: String(w?.code ?? ""),
      areas: (Array.isArray(w?.areas) ? w.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    }))
    .filter((w) => w.name);
}
function a2sMarineWarningToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "marine-warning") return null;
  return {
    key: ev.key,
    category: String(ev.category ?? ""),
    office: String(ev.office ?? ""),
    title: String(ev.title ?? ""),
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    warnings: marineWarningEntries(ev.warnings),
    reportDatetime: String(ev.reportDatetime ?? ""),
    validUntil: typeof ev.validUntil === "string" && ev.validUntil ? ev.validUntil : null,
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    source: "a2s",
  };
}
function a2sMarineForecastToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "marine-forecast") return null;
  return {
    key: ev.key,
    office: String(ev.office ?? ""),
    title: String(ev.title ?? ""),
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    warnings: marineWarningEntries(ev.warnings),
    reportDatetime: String(ev.reportDatetime ?? ""),
    targetDateTime: typeof ev.targetDateTime === "string" && ev.targetDateTime ? ev.targetDateTime : null,
    validUntil: typeof ev.validUntil === "string" && ev.validUntil ? ev.validUntil : null,
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    source: "a2s",
  };
}
function a2sForecastToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "forecast") return null;
  return {
    key: ev.key,
    category: String(ev.category ?? ""),
    office: String(ev.office ?? ""),
    title: String(ev.title ?? ""),
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    reportDatetime: String(ev.reportDatetime ?? ""),
    targetDateTime: typeof ev.targetDateTime === "string" && ev.targetDateTime ? ev.targetDateTime : null,
    validUntil: typeof ev.validUntil === "string" && ev.validUntil ? ev.validUntil : null,
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    source: "a2s",
  };
}
function a2sOutlookToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "outlook") return null;
  return {
    key: ev.key,
    category: String(ev.category ?? ""),
    office: String(ev.office ?? ""),
    title: String(ev.title ?? ""),
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    reportDatetime: String(ev.reportDatetime ?? ""),
    targetDateTime: typeof ev.targetDateTime === "string" && ev.targetDateTime ? ev.targetDateTime : null,
    validUntil: typeof ev.validUntil === "string" && ev.validUntil ? ev.validUntil : null,
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    source: "a2s",
  };
}
function a2sFdmaReportToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "fdma-report") return null;
  const figures = (r) => ({
    deaths: numOrNull(r?.deaths),
    deathsRelated: numOrNull(r?.deathsRelated),
    missing: numOrNull(r?.missing),
    injuredSerious: numOrNull(r?.injuredSerious),
    injuredMinor: numOrNull(r?.injuredMinor),
    injuredTotal: numOrNull(r?.injuredTotal),
    humanTotal: numOrNull(r?.humanTotal),
    housesDestroyed: numOrNull(r?.housesDestroyed),
    housesHalfDestroyed: numOrNull(r?.housesHalfDestroyed),
    housesFloodAbove: numOrNull(r?.housesFloodAbove),
    housesFloodBelow: numOrNull(r?.housesFloodBelow),
    housesPartial: numOrNull(r?.housesPartial),
    housesTotal: numOrNull(r?.housesTotal),
  });
  const damage = typeof ev.damage === "object" && ev.damage !== null ? ev.damage : {};
  const evacuation = typeof ev.evacuation === "object" && ev.evacuation !== null ? ev.evacuation : {};
  const evacRow = (r) => ({
    name: String(r?.name ?? ""),
    emergencyMunicipalities: numOrNull(r?.emergencyMunicipalities),
    emergencyHouseholds: numOrNull(r?.emergencyHouseholds),
    emergencyPersons: numOrNull(r?.emergencyPersons),
    instructionMunicipalities: numOrNull(r?.instructionMunicipalities),
    instructionHouseholds: numOrNull(r?.instructionHouseholds),
    instructionPersons: numOrNull(r?.instructionPersons),
  });
  return {
    key: ev.key,
    stem: String(ev.stem ?? ""),
    title: String(ev.title ?? ""),
    titleCore: String(ev.titleCore ?? ev.title ?? ""),
    reportNo: numOrNull(ev.reportNo) ?? 0,
    publishedAt: String(ev.publishedAt ?? ""),
    issuer: typeof ev.issuer === "string" && ev.issuer ? ev.issuer : null,
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    damagePrefectures: (Array.isArray(damage.prefectures) ? damage.prefectures : [])
      .map((r) => ({ name: String(r?.name ?? ""), ...figures(r) }))
      .filter((r) => r.name),
    damageTotal: { name: String(damage.total?.name ?? "\u5408\u8A08"), ...figures(damage.total ?? {}) },
    evacuationNote: typeof evacuation.note === "string" && evacuation.note ? evacuation.note : null,
    evacuationPrefectures: (Array.isArray(evacuation.prefectures) ? evacuation.prefectures : [])
      .map(evacRow)
      .filter((r) => r.name),
    evacuationTotal:
      typeof evacuation.total === "object" && evacuation.total !== null ? evacRow(evacuation.total) : null,
    hq: (Array.isArray(ev.hq) ? ev.hq : [])
      .map((h) => {
        const established = typeof h?.established === "object" && h.established !== null ? h.established : null;
        const abolished = typeof h?.abolished === "object" && h.abolished !== null ? h.abolished : null;
        return {
          prefecture: String(h?.prefecture ?? ""),
          body: typeof h?.body === "string" && h.body ? h.body : null,
          establishedText: typeof established?.text === "string" && established.text ? established.text : null,
          abolishedText: typeof abolished?.text === "string" && abolished.text ? abolished.text : null,
        };
      })
      .filter((h) => h.prefecture),
    sourceUrl: String(ev.sourceUrl ?? ""),
    source: "a2s",
  };
}
function a2sTideToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "tide") return null;
  const lat = numOrNull(ev.lat);
  const lon = numOrNull(ev.lon);
  return {
    key: ev.key,
    stationCode: String(ev.stationCode ?? ""),
    stationName: String(ev.stationName ?? ""),
    operatorType: String(ev.operatorType ?? ""),
    operatorName: String(ev.operatorName ?? ""),
    address: String(ev.address ?? ""),
    lat: lat !== null && lat >= -90 && lat <= 90 ? lat : 0,
    lon: lon !== null && lon >= -180 && lon <= 180 ? lon : 0,
    cityCode: String(ev.cityCode ?? ""),
    cityName: String(ev.cityName ?? ""),
    warningAreaCode: String(ev.warningAreaCode ?? ""),
    standardLevel4Cm: numOrNull(ev.standardLevel4Cm),
    standardLevel5Cm: numOrNull(ev.standardLevel5Cm),
    standardState: String(ev.standardState ?? "unknown"),
    observedAt: String(ev.observedAt ?? ""),
    levelCm: numOrNull(ev.levelCm) ?? 0,
    astroCm: numOrNull(ev.astroCm) ?? 0,
    departureCm: numOrNull(ev.departureCm) ?? 0,
    maxLevelCm: numOrNull(ev.maxLevelCm) ?? 0,
    maxDepartureCm: numOrNull(ev.maxDepartureCm) ?? 0,
    sourceUrl: String(ev.sourceUrl ?? ""),
    source: "a2s",
  };
}
function a2sLightningToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "lightning") return null;
  const levelCounts = {};
  if (typeof ev.levelCounts === "object" && ev.levelCounts !== null) {
    for (const [k, v] of Object.entries(ev.levelCounts)) {
      const n = numOrNull(v);
      if (n !== null) levelCounts[k] = n;
    }
  }
  return {
    key: ev.key,
    prefCode: String(ev.prefCode ?? ""),
    prefName: String(ev.prefName ?? ""),
    maxLevel: numOrNull(ev.maxLevel) ?? 0,
    maxLevelName: String(ev.maxLevelName ?? ""),
    municipalities: (Array.isArray(ev.municipalities) ? ev.municipalities : [])
      .map((m) => ({
        code: String(m?.code ?? ""),
        name: String(m?.name ?? ""),
        maxLevel: numOrNull(m?.maxLevel) ?? 0,
        meshCount: numOrNull(m?.meshCount) ?? 0,
      }))
      .filter((m) => m.name),
    meshCount: numOrNull(ev.meshCount) ?? 0,
    levelCounts,
    baseTime: String(ev.baseTime ?? ""),
    validTime: String(ev.validTime ?? ""),
    released: Boolean(ev.released),
    sourceUrl: String(ev.sourceUrl ?? ""),
    source: "a2s",
  };
}
function a2sRoadClosureToValue(ev) {
  if (!isA2sEvent(ev) || ev.kind !== "road-closure") return null;
  const strOrNull = (v) => (typeof v === "string" && v ? v : null);
  return {
    key: ev.key,
    provider: String(ev.provider ?? ""),
    administrator: String(ev.administrator ?? ""),
    roadName: String(ev.roadName ?? ""),
    routeCode: strOrNull(ev.routeCode),
    direction: strOrNull(ev.direction),
    section: String(ev.section ?? ""),
    sectionStart: strOrNull(ev.sectionStart),
    sectionEnd: strOrNull(ev.sectionEnd),
    category: String(ev.category ?? "other"),
    causeText: String(ev.causeText ?? ""),
    status: String(ev.status ?? "active"),
    startedAt: strOrNull(ev.startedAt),
    liftPlannedAt: strOrNull(ev.liftPlannedAt),
    announcedAt: strOrNull(ev.announcedAt),
    prefecture: strOrNull(ev.prefecture),
    roadClass: strOrNull(ev.roadClass),
    winter: Boolean(ev.winter),
    lengthKm: numOrNull(ev.lengthKm),
    note: strOrNull(ev.note),
    title: String(ev.title ?? ""),
    time: String(ev.time ?? ""),
    updatedAt: typeof ev.updatedAt === "string" ? ev.updatedAt : "",
    sourceUrl: String(ev.sourceUrl ?? ""),
    source: "a2s",
  };
}
const a2sQuakeRecords = /* @__PURE__ */ new Map();
const a2sWarningValues = /* @__PURE__ */ new Map();
const a2sTyphoonValues = /* @__PURE__ */ new Map();
const a2sFloodValues = /* @__PURE__ */ new Map();
const a2sSedimentValues = /* @__PURE__ */ new Map();
const a2sTornadoValues = /* @__PURE__ */ new Map();
const a2sRecordRainValues = /* @__PURE__ */ new Map();
const a2sLinearRainValues = /* @__PURE__ */ new Map();
const a2sVolcanoValues = /* @__PURE__ */ new Map();
const a2sRiverValues = /* @__PURE__ */ new Map();
const a2sDamValues = /* @__PURE__ */ new Map();
const a2sHeatValues = /* @__PURE__ */ new Map();
const a2sEvacuationValues = /* @__PURE__ */ new Map();
const a2sQuakeAdvisoryValues = /* @__PURE__ */ new Map();
const a2sWeatherInfoValues = /* @__PURE__ */ new Map();
const a2sPowerOutageValues = /* @__PURE__ */ new Map();
const a2sTelecomOutageValues = /* @__PURE__ */ new Map();
const a2sTideValues = /* @__PURE__ */ new Map();
const a2sLightningValues = /* @__PURE__ */ new Map();
const a2sFdmaReportValues = /* @__PURE__ */ new Map();
const a2sMarineWarningValues = /* @__PURE__ */ new Map();
const a2sMarineForecastValues = /* @__PURE__ */ new Map();
const a2sForecastValues = /* @__PURE__ */ new Map();
const a2sOutlookValues = /* @__PURE__ */ new Map();
const a2sRoadClosureValues = /* @__PURE__ */ new Map();
const a2sRoadClosureLifted = /* @__PURE__ */ new Map();
const a2sEvacuationLifted = /* @__PURE__ */ new Map();
let a2sEewValue = null;
let a2sTsunamiValue = null;
const LIST_KIND_CAP = 100;
function capByTime(map, timeOf) {
  if (map.size <= LIST_KIND_CAP) return;
  const sorted = [...map.entries()].sort((a, b) =>
    timeOf(a[1]) < timeOf(b[1]) ? -1 : timeOf(a[1]) > timeOf(b[1]) ? 1 : 0,
  );
  for (const [key] of sorted.slice(0, map.size - LIST_KIND_CAP)) map.delete(key);
}
const a2sSeenUpdatedAt = /* @__PURE__ */ new Map();
let a2sLastUpdatedAt = null;
let a2sOnChange = null;
function setA2sOnChange(fn) {
  a2sOnChange = typeof fn === "function" ? fn : null;
}
let a2sStreamPhase = "idle";
let a2sLastOkAtMs = null;
const A2S_CONNECTED_WINDOW_MS = 9e4;
function deriveA2sConnectionState(phase, lastOkAtMs, nowMs) {
  if (phase === "open") return "connected";
  if (lastOkAtMs !== null && nowMs - lastOkAtMs <= A2S_CONNECTED_WINDOW_MS) return "connected";
  if (phase === "connecting") return "reconnecting";
  if (phase === "idle") return lastOkAtMs === null ? "disconnected" : "reconnecting";
  return "disconnected";
}
function a2sConnectionState(nowMs = Date.now()) {
  return deriveA2sConnectionState(a2sStreamPhase, a2sLastOkAtMs, nowMs);
}
function a2sLastOkAt() {
  return a2sLastOkAtMs;
}
function a2sDataUpdatedAt() {
  return a2sLastUpdatedAt;
}
function noteA2sOk() {
  a2sLastOkAtMs = Date.now();
}
function setA2sStreamPhase(phase) {
  if (a2sStreamPhase === phase) return;
  a2sStreamPhase = phase;
  if (a2sOnChange) a2sOnChange();
}
function resetA2sStore() {
  a2sQuakeRecords.clear();
  a2sWarningValues.clear();
  a2sTyphoonValues.clear();
  a2sFloodValues.clear();
  a2sSedimentValues.clear();
  a2sTornadoValues.clear();
  a2sRecordRainValues.clear();
  a2sLinearRainValues.clear();
  a2sVolcanoValues.clear();
  a2sRiverValues.clear();
  a2sDamValues.clear();
  a2sHeatValues.clear();
  a2sEvacuationValues.clear();
  a2sEvacuationLifted.clear();
  a2sQuakeAdvisoryValues.clear();
  a2sWeatherInfoValues.clear();
  a2sPowerOutageValues.clear();
  a2sTelecomOutageValues.clear();
  a2sTideValues.clear();
  a2sLightningValues.clear();
  a2sFdmaReportValues.clear();
  a2sMarineWarningValues.clear();
  a2sMarineForecastValues.clear();
  a2sForecastValues.clear();
  a2sOutlookValues.clear();
  a2sRoadClosureValues.clear();
  a2sRoadClosureLifted.clear();
  a2sSeenUpdatedAt.clear();
  a2sEewValue = null;
  a2sTsunamiValue = null;
  a2sLastUpdatedAt = null;
  a2sLastOkAtMs = null;
  a2sWaterSeeded = false;
  a2sRoadClosureSeeded = false;
}
function currentEew() {
  return a2sEewValue;
}
function currentTsunami() {
  return a2sTsunamiValue;
}
function activeTyphoons() {
  return [...a2sTyphoonValues.values()].sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0));
}
function mergedQuakeList(limit = 10) {
  const merged = mergeQuakeRecords([...a2sQuakeRecords.values()], Number.MAX_SAFE_INTEGER);
  merged.sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0));
  return merged.slice(0, limit);
}
function activeWarnings() {
  return [...a2sWarningValues.values()].sort(
    (a, b) =>
      b.maxSeverity - a.maxSeverity ||
      (a.prefName < b.prefName ? -1 : a.prefName > b.prefName ? 1 : 0) ||
      (a.areaName < b.areaName ? -1 : a.areaName > b.areaName ? 1 : 0),
  );
}
function activeFloods() {
  return [...a2sFloodValues.values()].sort(
    (a, b) =>
      b.severity - a.severity ||
      (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0),
  );
}
function activeSediments() {
  return [...a2sSedimentValues.values()].sort(
    (a, b) =>
      (a.prefName < b.prefName ? -1 : a.prefName > b.prefName ? 1 : 0) ||
      (a.cityName < b.cityName ? -1 : a.cityName > b.cityName ? 1 : 0),
  );
}
function recentTornadoes(limit = 10) {
  return [...a2sTornadoValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}
function recentRecordRains(limit = 10) {
  return [...a2sRecordRainValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}
function recentLinearRains(limit = 10) {
  return [...a2sLinearRainValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}
function recentVolcanoes(limit = 10) {
  return [...a2sVolcanoValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}
function riverRecordCount() {
  return a2sRiverValues.size;
}
function riverAlerts() {
  return [...a2sRiverValues.values()]
    .filter((v) => v.stateSeverity >= 2)
    .sort(
      (a, b) =>
        b.stateSeverity - a.stateSeverity || (a.observedAt < b.observedAt ? 1 : a.observedAt > b.observedAt ? -1 : 0),
    );
}
function dischargingDams() {
  return [...a2sDamValues.values()]
    .filter((v) => v.discharging)
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
function activeHeatAlerts() {
  return [...a2sHeatValues.values()]
    .filter((v) => v.level >= 1)
    .sort((a, b) => b.level - a.level || (a.prefName < b.prefName ? -1 : a.prefName > b.prefName ? 1 : 0));
}
function activeEvacuations() {
  return [...a2sEvacuationValues.values()].sort(
    (a, b) =>
      (b.maxLevel ?? 0) - (a.maxLevel ?? 0) ||
      (a.prefName < b.prefName ? -1 : a.prefName > b.prefName ? 1 : 0) ||
      (a.cityName < b.cityName ? -1 : a.cityName > b.cityName ? 1 : 0),
  );
}
function recentLiftedEvacuations() {
  return [...a2sEvacuationLifted.values()].sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0));
}
function recentQuakeAdvisories(limit = 10) {
  return [...a2sQuakeAdvisoryValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}
function recentWeatherInfos(limit = 10) {
  return [...a2sWeatherInfoValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}
function activePowerOutages() {
  return [...a2sPowerOutageValues.values()]
    .filter((v) => v.status === "ongoing")
    .sort(
      (a, b) =>
        (b.totalHouseholds ?? -1) - (a.totalHouseholds ?? -1) ||
        (a.prefName < b.prefName ? -1 : a.prefName > b.prefName ? 1 : 0),
    );
}
function activeTelecomOutages() {
  const rank = (v) => (v.status === "down" ? 0 : 1);
  return [...a2sTelecomOutageValues.values()]
    .filter((v) => v.status !== "recovered")
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.carrier < b.carrier ? -1 : a.carrier > b.carrier ? 1 : 0) ||
        (a.carrierName < b.carrierName ? -1 : a.carrierName > b.carrierName ? 1 : 0),
    );
}
function tideStations() {
  const rank = (v) => (v.standardState === "above-level5" ? 0 : v.standardState === "above-level4" ? 1 : 2);
  return [...a2sTideValues.values()].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      b.maxDepartureCm - a.maxDepartureCm ||
      (a.stationName < b.stationName ? -1 : a.stationName > b.stationName ? 1 : 0),
  );
}
function activeLightning() {
  return [...a2sLightningValues.values()].sort(
    (a, b) =>
      b.maxLevel - a.maxLevel ||
      b.meshCount - a.meshCount ||
      (a.prefCode < b.prefCode ? -1 : a.prefCode > b.prefCode ? 1 : 0),
  );
}
function recentFdmaReports(limit = 5) {
  return [...a2sFdmaReportValues.values()]
    .sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : a.publishedAt > b.publishedAt ? -1 : 0))
    .slice(0, limit);
}
function recentMarineWarnings(limit = 10) {
  return [...a2sMarineWarningValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}
function recentMarineForecasts(limit = 10) {
  return [...a2sMarineForecastValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}
function recentForecasts(limit = 10) {
  return [...a2sForecastValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}
function recentOutlooks(limit = 10) {
  return [...a2sOutlookValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}
function roadClosureRecordCount() {
  return a2sRoadClosureValues.size;
}
function activeRoadClosures() {
  return [...a2sRoadClosureValues.values()].sort(
    (a, b) =>
      (a.prefecture === null ? 1 : 0) - (b.prefecture === null ? 1 : 0) ||
      (String(a.prefecture ?? "") < String(b.prefecture ?? "")
        ? -1
        : String(a.prefecture ?? "") > String(b.prefecture ?? "")
          ? 1
          : 0) ||
      (a.roadName < b.roadName ? -1 : a.roadName > b.roadName ? 1 : 0) ||
      (a.section < b.section ? -1 : a.section > b.section ? 1 : 0),
  );
}
function recentLiftedRoadClosures() {
  return [...a2sRoadClosureLifted.values()].sort((a, b) =>
    a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0,
  );
}
function applyA2sEvent(ev) {
  if (!isA2sEvent(ev)) return "invalid";
  const updatedAt = typeof ev.updatedAt === "string" ? ev.updatedAt : "";
  if (a2sSeenUpdatedAt.has(ev.key) && a2sSeenUpdatedAt.get(ev.key) === updatedAt) return "duplicate";
  if (ev.kind === "quake") {
    const converted = a2sQuakeToRecord(ev);
    if (!converted) return "invalid";
    a2sQuakeRecords.set(ev.key, converted);
  } else if (ev.kind === "eew") {
    const converted = a2sEewToValue(ev);
    if (!converted) return "invalid";
    a2sEewValue = mergeEewValue(a2sEewValue, converted);
  } else if (ev.kind === "tsunami") {
    const converted = a2sTsunamiToValue(ev);
    if (!converted) return "invalid";
    a2sTsunamiValue = mergeTsunamiValue(a2sTsunamiValue, converted);
  } else if (ev.kind === "warning") {
    const converted = a2sWarningToValue(ev);
    if (!converted) return "invalid";
    if (converted.released || converted.warnings.length === 0) a2sWarningValues.delete(ev.key);
    else a2sWarningValues.set(ev.key, converted);
  } else if (ev.kind === "typhoon") {
    const converted = a2sTyphoonToValue(ev);
    if (!converted) return "invalid";
    a2sTyphoonValues.set(ev.key, converted);
  } else if (ev.kind === "flood") {
    const converted = a2sFloodToValue(ev);
    if (!converted) return "invalid";
    a2sFloodValues.set(ev.key, converted);
    capByTime(a2sFloodValues, (v) => v.reportDatetime);
  } else if (ev.kind === "sediment") {
    const converted = a2sSedimentToValue(ev);
    if (!converted) return "invalid";
    if (ev.released === true) a2sSedimentValues.delete(ev.key);
    else a2sSedimentValues.set(ev.key, converted);
  } else if (ev.kind === "tornado") {
    const converted = a2sTornadoToValue(ev);
    if (!converted) return "invalid";
    a2sTornadoValues.set(ev.key, converted);
    capByTime(a2sTornadoValues, (v) => v.reportDatetime);
  } else if (ev.kind === "record-rain") {
    const converted = a2sRecordRainToValue(ev);
    if (!converted) return "invalid";
    a2sRecordRainValues.set(ev.key, converted);
    capByTime(a2sRecordRainValues, (v) => v.reportDatetime);
  } else if (ev.kind === "linear-rain") {
    const converted = a2sLinearRainToValue(ev);
    if (!converted) return "invalid";
    a2sLinearRainValues.set(ev.key, converted);
    capByTime(a2sLinearRainValues, (v) => v.reportDatetime);
  } else if (ev.kind === "volcano") {
    const converted = a2sVolcanoToValue(ev);
    if (!converted) return "invalid";
    a2sVolcanoValues.set(ev.key, converted);
    capByTime(a2sVolcanoValues, (v) => v.reportDatetime);
  } else if (ev.kind === "river") {
    const converted = a2sRiverToValue(ev);
    if (!converted) return "invalid";
    a2sRiverValues.set(ev.key, converted);
  } else if (ev.kind === "dam") {
    const converted = a2sDamToValue(ev);
    if (!converted) return "invalid";
    a2sDamValues.set(ev.key, converted);
  } else if (ev.kind === "heat") {
    const converted = a2sHeatToValue(ev);
    if (!converted) return "invalid";
    if (ev.released === true) a2sHeatValues.delete(ev.key);
    else a2sHeatValues.set(ev.key, converted);
  } else if (ev.kind === "evacuation") {
    const converted = a2sEvacuationToValue(ev);
    if (!converted) return "invalid";
    if (converted.status === "lifted") {
      a2sEvacuationValues.delete(ev.key);
      a2sEvacuationLifted.set(ev.key, converted);
    } else {
      a2sEvacuationValues.set(ev.key, converted);
      a2sEvacuationLifted.delete(ev.key);
    }
  } else if (ev.kind === "quake-advisory") {
    const converted = a2sQuakeAdvisoryToValue(ev);
    if (!converted) return "invalid";
    a2sQuakeAdvisoryValues.set(ev.key, converted);
    capByTime(a2sQuakeAdvisoryValues, (v) => v.reportDatetime);
  } else if (ev.kind === "weather-info") {
    const converted = a2sWeatherInfoToValue(ev);
    if (!converted) return "invalid";
    a2sWeatherInfoValues.set(ev.key, converted);
    capByTime(a2sWeatherInfoValues, (v) => v.reportDatetime);
  } else if (ev.kind === "power-outage") {
    const converted = a2sPowerOutageToValue(ev);
    if (!converted) return "invalid";
    if (converted.status === "recovered") a2sPowerOutageValues.delete(ev.key);
    else a2sPowerOutageValues.set(ev.key, converted);
  } else if (ev.kind === "telecom-outage") {
    const converted = a2sTelecomOutageToValue(ev);
    if (!converted) return "invalid";
    if (converted.status === "recovered") a2sTelecomOutageValues.delete(ev.key);
    else a2sTelecomOutageValues.set(ev.key, converted);
  } else if (ev.kind === "tide") {
    const converted = a2sTideToValue(ev);
    if (!converted) return "invalid";
    a2sTideValues.set(ev.key, converted);
  } else if (ev.kind === "lightning") {
    const converted = a2sLightningToValue(ev);
    if (!converted) return "invalid";
    if (converted.released) a2sLightningValues.delete(ev.key);
    else a2sLightningValues.set(ev.key, converted);
  } else if (ev.kind === "fdma-report") {
    const converted = a2sFdmaReportToValue(ev);
    if (!converted) return "invalid";
    a2sFdmaReportValues.set(ev.key, converted);
    capByTime(a2sFdmaReportValues, (v) => v.publishedAt);
  } else if (ev.kind === "marine-warning") {
    const converted = a2sMarineWarningToValue(ev);
    if (!converted) return "invalid";
    a2sMarineWarningValues.set(ev.key, converted);
    capByTime(a2sMarineWarningValues, (v) => v.reportDatetime);
  } else if (ev.kind === "marine-forecast") {
    const converted = a2sMarineForecastToValue(ev);
    if (!converted) return "invalid";
    a2sMarineForecastValues.set(ev.key, converted);
    capByTime(a2sMarineForecastValues, (v) => v.reportDatetime);
  } else if (ev.kind === "forecast") {
    const converted = a2sForecastToValue(ev);
    if (!converted) return "invalid";
    a2sForecastValues.set(ev.key, converted);
    capByTime(a2sForecastValues, (v) => v.reportDatetime);
  } else if (ev.kind === "outlook") {
    const converted = a2sOutlookToValue(ev);
    if (!converted) return "invalid";
    a2sOutlookValues.set(ev.key, converted);
    capByTime(a2sOutlookValues, (v) => v.reportDatetime);
  } else if (ev.kind === "road-closure") {
    const converted = a2sRoadClosureToValue(ev);
    if (!converted) return "invalid";
    if (converted.status === "lifted") {
      a2sRoadClosureValues.delete(ev.key);
      a2sRoadClosureLifted.set(ev.key, converted);
    } else {
      a2sRoadClosureValues.set(ev.key, converted);
      a2sRoadClosureLifted.delete(ev.key);
    }
  } else {
    return "invalid";
  }
  a2sSeenUpdatedAt.set(ev.key, updatedAt);
  if (
    ev.kind !== "river" &&
    ev.kind !== "dam" &&
    ev.kind !== "tide" &&
    ev.kind !== "road-closure" &&
    updatedAt &&
    (a2sLastUpdatedAt === null || updatedAt > a2sLastUpdatedAt)
  ) {
    a2sLastUpdatedAt = updatedAt;
  }
  return "applied";
}
async function fetchA2sJson(url, timeoutMs = 12e3) {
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
async function refreshA2sEvents(config = loadA2sConfig()) {
  if (!config?.enabled) return false;
  try {
    const data = await fetchA2sJson(a2sEventsUrl(config, a2sLastUpdatedAt, { limit: 200 }));
    const events = Array.isArray(data?.events) ? data.events : [];
    let changed = false;
    for (const ev of [...events].reverse()) {
      if (applyA2sEvent(ev) === "applied") changed = true;
    }
    noteA2sOk();
    if (changed && a2sOnChange) a2sOnChange();
    return true;
  } catch {
    return false;
  }
}
let a2sWaterSeeded = false;
const WATER_REFRESH_LIMIT = 1e3;
const WATER_SEED_LIMIT = 2e4;
async function refreshA2sWaterEvents(config = loadA2sConfig()) {
  if (!config?.enabled) return false;
  const seeding = !a2sWaterSeeded;
  const limit = seeding ? WATER_SEED_LIMIT : WATER_REFRESH_LIMIT;
  let ok = false;
  let changed = false;
  for (const kind of ["river", "dam", "tide"]) {
    try {
      const data = await fetchA2sJson(a2sEventsUrl(config, null, { kind, limit }), seeding ? 3e4 : 12e3);
      const events = Array.isArray(data?.events) ? data.events : [];
      for (const ev of [...events].reverse()) {
        if (applyA2sEvent(ev) === "applied") changed = true;
      }
      ok = true;
      if (seeding && kind === "river") a2sWaterSeeded = true;
    } catch {}
  }
  if (ok) noteA2sOk();
  if (changed && a2sOnChange) a2sOnChange();
  return ok;
}
let a2sRoadClosureSeeded = false;
const ROAD_CLOSURE_SEED_LIMIT = 5e3;
const ROAD_CLOSURE_REFRESH_LIMIT = 1e3;
async function refreshA2sRoadClosureEvents(config = loadA2sConfig()) {
  if (!config?.enabled) return false;
  const seeding = !a2sRoadClosureSeeded;
  const limit = seeding ? ROAD_CLOSURE_SEED_LIMIT : ROAD_CLOSURE_REFRESH_LIMIT;
  try {
    const data = await fetchA2sJson(a2sEventsUrl(config, null, { kind: "road-closure", limit }), seeding ? 3e4 : 12e3);
    const events = Array.isArray(data?.events) ? data.events : [];
    let changed = false;
    for (const ev of [...events].reverse()) {
      if (applyA2sEvent(ev) === "applied") changed = true;
    }
    a2sRoadClosureSeeded = true;
    noteA2sOk();
    if (changed && a2sOnChange) a2sOnChange();
    return true;
  } catch {
    return false;
  }
}
const QUAKE_LIST_LIMIT = 1e3;
const QUAKE_WINDOW_MS = 72 * 60 * 6e4;
function withinQuakeWindow(q, nowMs) {
  const t = parseJstTime(q.time)?.getTime() ?? null;
  if (t === null) return true;
  return nowMs - t <= QUAKE_WINDOW_MS && t - nowMs <= 6e4;
}
async function fetchA2sQuakes(config = loadA2sConfig(), limit = 100) {
  if (!config?.enabled) return [];
  const data = await fetchA2sJson(a2sEventsUrl(config, null, { kind: "quake", limit }));
  const events = Array.isArray(data?.events) ? data.events : [];
  const records = [];
  for (const ev of events) {
    const rec = a2sQuakeToRecord(ev);
    if (rec) records.push(rec);
  }
  const merged = mergeQuakeRecords(records, Number.MAX_SAFE_INTEGER);
  merged.sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0));
  return merged;
}
async function fetchA2sStatus(config = loadA2sConfig()) {
  if (!config?.enabled) return null;
  const status = await fetchA2sJson(`${config.baseUrl}/status`);
  noteA2sOk();
  return status;
}
let a2sEventSource = null;
let a2sStreamConfigKey = "";
function startA2sStream(config = loadA2sConfig()) {
  if (!config?.enabled || typeof EventSource === "undefined") return false;
  const configKey = config.baseUrl;
  if (a2sEventSource && a2sStreamConfigKey === configKey) return true;
  stopA2sStream();
  let es;
  try {
    es = new EventSource(a2sStreamUrl(config));
  } catch {
    return false;
  }
  a2sEventSource = es;
  a2sStreamConfigKey = configKey;
  setA2sStreamPhase("connecting");
  let replay = true;
  let replayChanged = false;
  es.addEventListener("open", () => {
    setA2sStreamPhase("open");
    noteA2sOk();
  });
  es.addEventListener("ready", () => {
    setA2sStreamPhase("open");
    noteA2sOk();
    replay = false;
    if (replayChanged) {
      replayChanged = false;
      if (a2sOnChange) a2sOnChange();
    }
  });
  for (const kind of A2S_EVENT_KINDS) {
    es.addEventListener(kind, (event) => {
      let ev;
      try {
        ev = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!ev || ev.kind !== kind) return;
      noteA2sOk();
      if (applyA2sEvent(ev) !== "applied") return;
      if (replay) replayChanged = true;
      else if (a2sOnChange) a2sOnChange();
    });
  }
  es.addEventListener("error", () => {
    replay = true;
    setA2sStreamPhase(es.readyState === 2 ? "closed" : "connecting");
  });
  return true;
}
function stopA2sStream() {
  if (a2sEventSource) {
    try {
      a2sEventSource.close();
    } catch {}
    a2sEventSource = null;
  }
  a2sStreamConfigKey = "";
  setA2sStreamPhase("idle");
}
export {
  A2S_CONNECTED_WINDOW_MS,
  A2S_EVENT_KINDS,
  QUAKE_LIST_LIMIT,
  QUAKE_TYPE_RANK,
  QUAKE_WINDOW_MS,
  a2sConnectionState,
  a2sDamToValue,
  a2sDataUpdatedAt,
  a2sEewToValue,
  a2sEvacuationToValue,
  a2sEventsUrl,
  a2sFdmaReportToValue,
  a2sFloodToValue,
  a2sForecastToValue,
  a2sHeatToValue,
  a2sLastOkAt,
  a2sLightningToValue,
  a2sLinearRainToValue,
  a2sMarineForecastToValue,
  a2sMarineWarningToValue,
  a2sOutlookToValue,
  a2sPowerOutageToValue,
  a2sQuakeAdvisoryToValue,
  a2sQuakeToRecord,
  a2sRecordRainToValue,
  a2sRiverToValue,
  a2sRoadClosureToValue,
  a2sSedimentToValue,
  a2sStreamUrl,
  a2sTelecomOutageToValue,
  a2sTideToValue,
  a2sTornadoToValue,
  a2sTsunamiToValue,
  a2sTyphoonToValue,
  a2sVolcanoToValue,
  a2sWarningToValue,
  a2sWeatherInfoToValue,
  activeEvacuations,
  activeFloods,
  activeHeatAlerts,
  activeLightning,
  activePowerOutages,
  activeRoadClosures,
  activeSediments,
  activeTelecomOutages,
  activeTyphoons,
  activeWarnings,
  applyA2sEvent,
  compareTimeStr,
  currentEew,
  currentTsunami,
  deriveA2sConnectionState,
  dischargingDams,
  eewIdentityKey,
  fetchA2sJson,
  fetchA2sQuakes,
  fetchA2sStatus,
  isA2sEvent,
  loadA2sConfig,
  maxObservedPoint,
  mergeEewValue,
  mergeQuakeGroup,
  mergeQuakeRecords,
  mergeTsunamiValue,
  mergedQuakeList,
  parseA2sConfig,
  parseQuakeLg,
  recentFdmaReports,
  recentForecasts,
  recentLiftedEvacuations,
  recentLiftedRoadClosures,
  recentLinearRains,
  recentMarineForecasts,
  recentMarineWarnings,
  recentOutlooks,
  recentQuakeAdvisories,
  recentRecordRains,
  recentTornadoes,
  recentVolcanoes,
  recentWeatherInfos,
  refreshA2sEvents,
  refreshA2sRoadClosureEvents,
  refreshA2sWaterEvents,
  resetA2sStore,
  riverAlerts,
  riverRecordCount,
  roadClosureRecordCount,
  roundedCoordKey,
  setA2sOnChange,
  startA2sStream,
  stopA2sStream,
  tideStations,
  toHalfWidthLabelText,
  withinQuakeWindow,
};
