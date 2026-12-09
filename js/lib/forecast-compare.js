// ==========================================
// 🌦️ 予報くらべのデータ処理
// 気象庁予報と各モデルの予報を取得し、比較できる形へ整える。
// ==========================================

import { fetchJson, FORECAST_URL, numOrNull } from "./core.js";
const COMPARE_REGIONS = [
  "\u5317\u6D77\u9053",
  "\u6771\u5317",
  "\u95A2\u6771\u7532\u4FE1",
  "\u5317\u9678",
  "\u6771\u6D77",
  "\u8FD1\u757F",
  "\u4E2D\u56FD",
  "\u56DB\u56FD",
  "\u4E5D\u5DDE",
  "\u6C96\u7E04",
];
const FORECAST_CAPITALS = [
  { region: "\u5317\u6D77\u9053", city: "\u672D\u5E4C", lat: 43.06, lon: 141.35, office: "016000" },
  { region: "\u6771\u5317", city: "\u9752\u68EE", lat: 40.82, lon: 140.75, office: "020000" },
  { region: "\u6771\u5317", city: "\u76DB\u5CA1", lat: 39.7, lon: 141.15, office: "030000" },
  { region: "\u6771\u5317", city: "\u4ED9\u53F0", lat: 38.27, lon: 140.87, office: "040000" },
  { region: "\u6771\u5317", city: "\u79CB\u7530", lat: 39.72, lon: 140.1, office: "050000" },
  { region: "\u6771\u5317", city: "\u5C71\u5F62", lat: 38.24, lon: 140.36, office: "060000" },
  { region: "\u6771\u5317", city: "\u798F\u5CF6", lat: 37.75, lon: 140.47, office: "070000" },
  { region: "\u95A2\u6771\u7532\u4FE1", city: "\u6C34\u6238", lat: 36.34, lon: 140.45, office: "080000" },
  { region: "\u95A2\u6771\u7532\u4FE1", city: "\u5B87\u90FD\u5BAE", lat: 36.57, lon: 139.88, office: "090000" },
  { region: "\u95A2\u6771\u7532\u4FE1", city: "\u524D\u6A4B", lat: 36.39, lon: 139.06, office: "100000" },
  { region: "\u95A2\u6771\u7532\u4FE1", city: "\u3055\u3044\u305F\u307E", lat: 35.86, lon: 139.65, office: "110000" },
  { region: "\u95A2\u6771\u7532\u4FE1", city: "\u5343\u8449", lat: 35.61, lon: 140.12, office: "120000" },
  { region: "\u95A2\u6771\u7532\u4FE1", city: "\u6771\u4EAC", lat: 35.69, lon: 139.69, office: "130000" },
  { region: "\u95A2\u6771\u7532\u4FE1", city: "\u6A2A\u6D5C", lat: 35.45, lon: 139.64, office: "140000" },
  { region: "\u95A2\u6771\u7532\u4FE1", city: "\u7532\u5E9C", lat: 35.66, lon: 138.57, office: "190000" },
  { region: "\u95A2\u6771\u7532\u4FE1", city: "\u9577\u91CE", lat: 36.65, lon: 138.18, office: "200000" },
  { region: "\u5317\u9678", city: "\u65B0\u6F5F", lat: 37.92, lon: 139.06, office: "150000" },
  { region: "\u5317\u9678", city: "\u5BCC\u5C71", lat: 36.7, lon: 137.21, office: "160000" },
  { region: "\u5317\u9678", city: "\u91D1\u6CA2", lat: 36.59, lon: 136.63, office: "170000" },
  { region: "\u5317\u9678", city: "\u798F\u4E95", lat: 36.07, lon: 136.22, office: "180000" },
  { region: "\u6771\u6D77", city: "\u5C90\u961C", lat: 35.42, lon: 136.76, office: "210000" },
  { region: "\u6771\u6D77", city: "\u9759\u5CA1", lat: 34.98, lon: 138.38, office: "220000" },
  { region: "\u6771\u6D77", city: "\u540D\u53E4\u5C4B", lat: 35.18, lon: 136.91, office: "230000" },
  { region: "\u6771\u6D77", city: "\u6D25", lat: 34.72, lon: 136.51, office: "240000" },
  { region: "\u8FD1\u757F", city: "\u5927\u6D25", lat: 35.02, lon: 135.85, office: "250000" },
  { region: "\u8FD1\u757F", city: "\u4EAC\u90FD", lat: 35.02, lon: 135.76, office: "260000" },
  { region: "\u8FD1\u757F", city: "\u5927\u962A", lat: 34.69, lon: 135.5, office: "270000" },
  { region: "\u8FD1\u757F", city: "\u795E\u6238", lat: 34.69, lon: 135.2, office: "280000" },
  { region: "\u8FD1\u757F", city: "\u5948\u826F", lat: 34.69, lon: 135.83, office: "290000" },
  { region: "\u8FD1\u757F", city: "\u548C\u6B4C\u5C71", lat: 34.23, lon: 135.17, office: "300000" },
  { region: "\u4E2D\u56FD", city: "\u9CE5\u53D6", lat: 35.5, lon: 134.24, office: "310000" },
  { region: "\u4E2D\u56FD", city: "\u677E\u6C5F", lat: 35.47, lon: 133.05, office: "320000" },
  { region: "\u4E2D\u56FD", city: "\u5CA1\u5C71", lat: 34.66, lon: 133.92, office: "330000" },
  { region: "\u4E2D\u56FD", city: "\u5E83\u5CF6", lat: 34.4, lon: 132.46, office: "340000" },
  { region: "\u4E2D\u56FD", city: "\u5C71\u53E3", lat: 34.19, lon: 131.47, office: "350000" },
  { region: "\u56DB\u56FD", city: "\u5FB3\u5CF6", lat: 34.07, lon: 134.56, office: "360000" },
  { region: "\u56DB\u56FD", city: "\u9AD8\u677E", lat: 34.34, lon: 134.05, office: "370000" },
  { region: "\u56DB\u56FD", city: "\u677E\u5C71", lat: 33.84, lon: 132.77, office: "380000" },
  { region: "\u56DB\u56FD", city: "\u9AD8\u77E5", lat: 33.55, lon: 133.53, office: "390000" },
  { region: "\u4E5D\u5DDE", city: "\u798F\u5CA1", lat: 33.61, lon: 130.42, office: "400000" },
  { region: "\u4E5D\u5DDE", city: "\u4F50\u8CC0", lat: 33.25, lon: 130.3, office: "410000" },
  { region: "\u4E5D\u5DDE", city: "\u9577\u5D0E", lat: 32.79, lon: 129.87, office: "420000" },
  { region: "\u4E5D\u5DDE", city: "\u718A\u672C", lat: 32.79, lon: 130.74, office: "430000" },
  { region: "\u4E5D\u5DDE", city: "\u5927\u5206", lat: 33.24, lon: 131.61, office: "440000" },
  { region: "\u4E5D\u5DDE", city: "\u5BAE\u5D0E", lat: 31.91, lon: 131.42, office: "450000" },
  { region: "\u4E5D\u5DDE", city: "\u9E7F\u5150\u5CF6", lat: 31.59, lon: 130.56, office: "460100" },
  { region: "\u6C96\u7E04", city: "\u90A3\u8987", lat: 26.21, lon: 127.68, office: "471000" },
];
const COMPARE_MODEL_IDS = ["ecmwf_ifs025", "gfs_seamless", "jma_seamless"];
const COMPARE_MODEL_LABELS = {
  ecmwf_ifs025: "ECMWF",
  gfs_seamless: "GFS",
  jma_seamless: "\u6C17\u8C61\u5E81\u30E2\u30C7\u30EB",
};
const COMPARE_MODEL_NOTES = {
  ecmwf_ifs025: "ECMWF IFS",
  gfs_seamless: "GFS\uFF08NOAA\uFF09",
  jma_seamless: "\u6C17\u8C61\u5E81 MSM/GSM",
};
const JMA_FORECAST_URL = (office) => `https://www.jma.go.jp/bosai/forecast/data/forecast/${office}.json`;
function strArray(v) {
  return Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : "")) : [];
}
function parseJmaForecast(json, city) {
  const report = Array.isArray(json) ? json[0] : json;
  if (!report || typeof report !== "object") return null;
  const root = report.timeSeries;
  if (!Array.isArray(root) || root.length < 2) return null;
  const series = root;
  const weatherSeries = series[0];
  const weatherDefines = strArray(weatherSeries.timeDefines);
  const weatherArea = weatherSeries.areas?.[0];
  const weathers = strArray(weatherArea?.weathers);
  if (weatherDefines.length === 0 || weathers.length === 0) return null;
  const dates = weatherDefines.slice(0, 2).map((t) => t.slice(0, 10));
  const popByDate = /* @__PURE__ */ new Map();
  const popSeries = series[1];
  const popDefines = strArray(popSeries?.timeDefines);
  const pops = popSeries?.areas?.[0]?.pops;
  if (Array.isArray(pops)) {
    pops.forEach((v, i) => {
      const date = (popDefines[i] ?? "").slice(0, 10);
      const n = numOrNull(v);
      if (!date || n === null) return;
      const cur = popByDate.get(date);
      if (cur === void 0 || n > cur) popByDate.set(date, n);
    });
  }
  const tempByDate = /* @__PURE__ */ new Map();
  const tempSeries = series[2];
  if (tempSeries) {
    const point = tempSeries.areas?.find((a) => a.area?.name === city);
    const defines = strArray(tempSeries.timeDefines);
    const temps = point?.temps;
    if (point && Array.isArray(temps)) {
      temps.forEach((v, i) => {
        const define = defines[i] ?? "";
        const date = define.slice(0, 10);
        const hour = define.slice(11, 13);
        if (!date) return;
        const entry = tempByDate.get(date) ?? { tMin: null, tMax: null };
        if (hour === "00") entry.tMin = numOrNull(v);
        else if (hour === "09") entry.tMax = numOrNull(v);
        tempByDate.set(date, entry);
      });
    }
  }
  const day = (i) => {
    const date = dates[i] ?? "";
    const t = tempByDate.get(date);
    return {
      weather: weathers[i] ? weathers[i].replaceAll("\u3000", " ") : null,
      popMax: popByDate.get(date) ?? null,
      tMin: t?.tMin ?? null,
      tMax: t?.tMax ?? null,
    };
  };
  const reportDatetime = report.reportDatetime;
  return { days: [day(0), day(1)], reportDatetime: typeof reportDatetime === "string" ? reportDatetime : null };
}
function buildModelCompareUrl(points, model) {
  const params = new URLSearchParams({
    latitude: points.map((p) => String(p.lat)).join(","),
    longitude: points.map((p) => String(p.lon)).join(","),
    models: model,
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "Asia/Tokyo",
    forecast_days: "2",
  });
  return `${FORECAST_URL}?${params.toString()}`;
}
function parseModelCompareResponse(json, model, count) {
  const items = Array.isArray(json) ? json : json && typeof json === "object" ? [json] : [];
  const out = [];
  for (let i = 0; i < count; i++) {
    const item = items[i];
    const daily = item?.daily;
    if (!daily || typeof daily !== "object") {
      out.push(null);
      continue;
    }
    const arr = (base) => {
      const suffixed = daily[`${base}_${model}`];
      if (Array.isArray(suffixed)) return suffixed;
      const plain = daily[base];
      return Array.isArray(plain) ? plain : [];
    };
    const codes = arr("weather_code");
    const maxs = arr("temperature_2m_max");
    const mins = arr("temperature_2m_min");
    const pops = arr("precipitation_probability_max");
    if (codes.length === 0 && maxs.length === 0 && mins.length === 0) {
      out.push(null);
      continue;
    }
    const day = (k) => ({
      code: numOrNull(codes[k]),
      tMin: numOrNull(mins[k]),
      tMax: numOrNull(maxs[k]),
      popMax: numOrNull(pops[k]),
    });
    out.push([day(0), day(1)]);
  }
  return out;
}
const CHUNK_SIZE = 12;
const CHUNK_PAUSE_MS = 400;
const OFFICE_CONCURRENCY = 6;
function emptyCompareData(now) {
  return {
    fetchedAt: now,
    jmaReportDatetime: null,
    jma: FORECAST_CAPITALS.map(() => null),
    models: {
      ecmwf_ifs025: FORECAST_CAPITALS.map(() => null),
      gfs_seamless: FORECAST_CAPITALS.map(() => null),
      jma_seamless: FORECAST_CAPITALS.map(() => null),
    },
    sourceOk: { jma: false, ecmwf_ifs025: false, gfs_seamless: false, jma_seamless: false },
  };
}
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function fetchJmaInto(data) {
  const offices = [...new Set(FORECAST_CAPITALS.map((c) => c.office))];
  let next = 0;
  let anyOk = false;
  const worker = async () => {
    while (next < offices.length) {
      const office = offices[next++];
      try {
        const json = await fetchJson(JMA_FORECAST_URL(office), 15e3);
        FORECAST_CAPITALS.forEach((cap, i) => {
          if (cap.office !== office) return;
          const parsed = parseJmaForecast(json, cap.city);
          if (parsed) {
            data.jma[i] = parsed.days;
            anyOk = true;
            if (parsed.reportDatetime && (!data.jmaReportDatetime || parsed.reportDatetime > data.jmaReportDatetime)) {
              data.jmaReportDatetime = parsed.reportDatetime;
            }
          }
        });
      } catch {}
    }
  };
  await Promise.all(Array.from({ length: OFFICE_CONCURRENCY }, () => worker()));
  data.sourceOk.jma = anyOk;
}
async function fetchModelInto(data, model) {
  let anyOk = false;
  for (let start = 0; start < FORECAST_CAPITALS.length; start += CHUNK_SIZE) {
    const chunk = FORECAST_CAPITALS.slice(start, start + CHUNK_SIZE);
    try {
      const json = await fetchJson(buildModelCompareUrl(chunk, model), 2e4);
      const parsed = parseModelCompareResponse(json, model, chunk.length);
      parsed.forEach((days, j) => {
        if (days) {
          data.models[model][start + j] = days;
          anyOk = true;
        }
      });
    } catch {}
    if (start + CHUNK_SIZE < FORECAST_CAPITALS.length) await pause(CHUNK_PAUSE_MS);
  }
  data.sourceOk[model] = anyOk;
}
async function fetchCompareData(onUpdate) {
  const data = emptyCompareData(Date.now());
  const jobs = [
    fetchJmaInto(data).then(() => onUpdate?.({ ...data }, "jma")),
    ...COMPARE_MODEL_IDS.map((m) => fetchModelInto(data, m).then(() => onUpdate?.({ ...data }, m))),
  ];
  await Promise.all(jobs);
  data.fetchedAt = Date.now();
  return data;
}
const COMPARE_CACHE_KEY = "bosai-forecast-compare-v1";
const COMPARE_CACHE_TTL_MS = 30 * 6e4;
function parseCompareCache(text, nowMs) {
  if (!text) return null;
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.fetchedAt !== "number" || nowMs - parsed.fetchedAt > COMPARE_CACHE_TTL_MS) return null;
    if (!Array.isArray(parsed.jma) || parsed.jma.length !== FORECAST_CAPITALS.length) return null;
    if (!parsed.models || !parsed.sourceOk) return null;
    return parsed;
  } catch {
    return null;
  }
}
function serializeCompareCache(data) {
  return JSON.stringify(data);
}
function tempRangeLabel(tMin, tMax) {
  if (tMin === null && tMax === null) return "\u2015";
  const f = (v) => (v === null ? "\u2015" : `${Math.round(v)}\xB0`);
  return `${f(tMin)}/${f(tMax)}`;
}
function popLabel(popMax) {
  return popMax === null ? "\u964D\u6C34\u78BA\u7387 \u2015" : `\u964D\u6C34\u78BA\u7387 ${Math.round(popMax)}%`;
}
export {
  COMPARE_CACHE_KEY,
  COMPARE_CACHE_TTL_MS,
  COMPARE_MODEL_IDS,
  COMPARE_MODEL_LABELS,
  COMPARE_MODEL_NOTES,
  COMPARE_REGIONS,
  FORECAST_CAPITALS,
  JMA_FORECAST_URL,
  buildModelCompareUrl,
  fetchCompareData,
  fetchJmaInto,
  fetchModelInto,
  parseCompareCache,
  parseJmaForecast,
  parseModelCompareResponse,
  popLabel,
  serializeCompareCache,
  tempRangeLabel,
};
