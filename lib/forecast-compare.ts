/* bosai — multi-source forecast comparison (天気予報くらべ).
   The dashboard weather panel shows one blended view; this module
   backs a page that puts the sources side by side for the 47
   prefectural capitals: the JMA official forecast (府県天気予報)
   and three raw numerical models via Open-Meteo (ECMWF IFS, GFS,
   and the JMA MSM/GSM model). Cross-checking is the point of the
   page, so the sources are fetched and held independently: one
   source failing marks only its own column unavailable, and no
   value is ever synthesised to fill a gap (a model that does not
   publish precipitation probability — the JMA model — shows a
   dash, not a borrowed number).
   Contracts (verified against the live APIs on 2026-12-07):
   - JMA: https://www.jma.go.jp/bosai/forecast/data/forecast/<office>.json
     timeSeries[0] areas[0] is the primary area's weather text,
     timeSeries[1] pops are 6-hour slots (the daily figure is the
     max over the day's slots), timeSeries[2] temps are per city
     point; a temps entry at 00:00 is that day's minimum and at
     09:00 its maximum.
   - Open-Meteo: one request carries many locations (the response
     is an array in request order). Each compare request names
     exactly ONE model; the API then returns that model's daily
     series under PLAIN keys (verified live 2026-12-07 — the
     model-suffixed keys appear only on multi-model requests).
     The parser therefore reads the suffixed key first and falls
     back to the plain key: with a single model named, the plain
     series is unambiguously that model's (unlike the blended
     best_match keys of a multi-model response, which
     lib/weather.ts rightly never reads). ecmwf_ifs025 is the
     ECMWF model that returns data (ecmwf_ifs04 returns nulls).
     Requests are chunked and sent sequentially: the free tier
     rate-limits bursts (HTTP 429 was observed when hammering).
     Hub-first (調査項目 B-3): the hub (A.A.S) now fetches the
     same sources on a 30-minute cycle and serves the comparison
     as the master dataset `forecast-compare`
     (GET /v1/master/forecast-compare, version 1). This page
     reads that snapshot first through the same-origin proxy
     (/api/a2s/master/forecast-compare — the token stays
     server-side, as with the other master datasets) and only
     falls back to the direct fetching above when the hub
     snapshot is unreachable, an HTTP error (including 503
     master_unavailable), malformed, or has no source ready yet.
     A partially-ready snapshot is used as-is: a source the hub
     has never fetched successfully arrives with ready:false and
     null values and renders as that source's failure, exactly
     like a direct-fetch failure. */

import { fetchJson, FORECAST_URL, numOrNull } from "./core";

// ==========================================
// 📍 The 47 prefectural capitals and their JMA offices
// ==========================================
export interface CapitalPoint {
  region: string;
  city: string;
  lat: number;
  lon: number;
  office: string;
}

export const COMPARE_REGIONS = [
  "北海道",
  "東北",
  "関東甲信",
  "北陸",
  "東海",
  "近畿",
  "中国",
  "四国",
  "九州",
  "沖縄",
] as const;

export const FORECAST_CAPITALS: CapitalPoint[] = [
  { region: "北海道", city: "札幌", lat: 43.06, lon: 141.35, office: "016000" },
  { region: "東北", city: "青森", lat: 40.82, lon: 140.75, office: "020000" },
  { region: "東北", city: "盛岡", lat: 39.7, lon: 141.15, office: "030000" },
  { region: "東北", city: "仙台", lat: 38.27, lon: 140.87, office: "040000" },
  { region: "東北", city: "秋田", lat: 39.72, lon: 140.1, office: "050000" },
  { region: "東北", city: "山形", lat: 38.24, lon: 140.36, office: "060000" },
  { region: "東北", city: "福島", lat: 37.75, lon: 140.47, office: "070000" },
  { region: "関東甲信", city: "水戸", lat: 36.34, lon: 140.45, office: "080000" },
  { region: "関東甲信", city: "宇都宮", lat: 36.57, lon: 139.88, office: "090000" },
  { region: "関東甲信", city: "前橋", lat: 36.39, lon: 139.06, office: "100000" },
  { region: "関東甲信", city: "さいたま", lat: 35.86, lon: 139.65, office: "110000" },
  { region: "関東甲信", city: "千葉", lat: 35.61, lon: 140.12, office: "120000" },
  { region: "関東甲信", city: "東京", lat: 35.69, lon: 139.69, office: "130000" },
  { region: "関東甲信", city: "横浜", lat: 35.45, lon: 139.64, office: "140000" },
  { region: "関東甲信", city: "甲府", lat: 35.66, lon: 138.57, office: "190000" },
  { region: "関東甲信", city: "長野", lat: 36.65, lon: 138.18, office: "200000" },
  { region: "北陸", city: "新潟", lat: 37.92, lon: 139.06, office: "150000" },
  { region: "北陸", city: "富山", lat: 36.7, lon: 137.21, office: "160000" },
  { region: "北陸", city: "金沢", lat: 36.59, lon: 136.63, office: "170000" },
  { region: "北陸", city: "福井", lat: 36.07, lon: 136.22, office: "180000" },
  { region: "東海", city: "岐阜", lat: 35.42, lon: 136.76, office: "210000" },
  { region: "東海", city: "静岡", lat: 34.98, lon: 138.38, office: "220000" },
  { region: "東海", city: "名古屋", lat: 35.18, lon: 136.91, office: "230000" },
  { region: "東海", city: "津", lat: 34.72, lon: 136.51, office: "240000" },
  { region: "近畿", city: "大津", lat: 35.02, lon: 135.85, office: "250000" },
  { region: "近畿", city: "京都", lat: 35.02, lon: 135.76, office: "260000" },
  { region: "近畿", city: "大阪", lat: 34.69, lon: 135.5, office: "270000" },
  { region: "近畿", city: "神戸", lat: 34.69, lon: 135.2, office: "280000" },
  { region: "近畿", city: "奈良", lat: 34.69, lon: 135.83, office: "290000" },
  { region: "近畿", city: "和歌山", lat: 34.23, lon: 135.17, office: "300000" },
  { region: "中国", city: "鳥取", lat: 35.5, lon: 134.24, office: "310000" },
  { region: "中国", city: "松江", lat: 35.47, lon: 133.05, office: "320000" },
  { region: "中国", city: "岡山", lat: 34.66, lon: 133.92, office: "330000" },
  { region: "中国", city: "広島", lat: 34.4, lon: 132.46, office: "340000" },
  { region: "中国", city: "山口", lat: 34.19, lon: 131.47, office: "350000" },
  { region: "四国", city: "徳島", lat: 34.07, lon: 134.56, office: "360000" },
  { region: "四国", city: "高松", lat: 34.34, lon: 134.05, office: "370000" },
  { region: "四国", city: "松山", lat: 33.84, lon: 132.77, office: "380000" },
  { region: "四国", city: "高知", lat: 33.55, lon: 133.53, office: "390000" },
  { region: "九州", city: "福岡", lat: 33.61, lon: 130.42, office: "400000" },
  { region: "九州", city: "佐賀", lat: 33.25, lon: 130.3, office: "410000" },
  { region: "九州", city: "長崎", lat: 32.79, lon: 129.87, office: "420000" },
  { region: "九州", city: "熊本", lat: 32.79, lon: 130.74, office: "430000" },
  { region: "九州", city: "大分", lat: 33.24, lon: 131.61, office: "440000" },
  { region: "九州", city: "宮崎", lat: 31.91, lon: 131.42, office: "450000" },
  { region: "九州", city: "鹿児島", lat: 31.59, lon: 130.56, office: "460100" },
  { region: "沖縄", city: "那覇", lat: 26.21, lon: 127.68, office: "471000" },
];

// ==========================================
// 🌐 Sources
// ==========================================
export const COMPARE_MODEL_IDS = ["ecmwf_ifs025", "gfs_seamless", "jma_seamless"] as const;
export type CompareModelId = (typeof COMPARE_MODEL_IDS)[number];
export const COMPARE_MODEL_LABELS: Record<CompareModelId, string> = {
  ecmwf_ifs025: "ECMWF",
  gfs_seamless: "GFS",
  jma_seamless: "気象庁モデル",
};
export const COMPARE_MODEL_NOTES: Record<CompareModelId, string> = {
  ecmwf_ifs025: "ECMWF IFS",
  gfs_seamless: "GFS（NOAA）",
  jma_seamless: "気象庁 MSM/GSM",
};

export const JMA_FORECAST_URL = (office: string) =>
  `https://www.jma.go.jp/bosai/forecast/data/forecast/${office}.json`;

// ==========================================
// 📊 Row shapes (index 0 = today, 1 = tomorrow)
// ==========================================
export interface JmaCompareDay {
  weather: string | null;
  popMax: number | null;
  tMin: number | null;
  tMax: number | null;
}
export interface ModelCompareDay {
  code: number | null;
  tMin: number | null;
  tMax: number | null;
  popMax: number | null;
}
export type DayPair<T> = [T, T];

export interface CompareData {
  fetchedAt: number;
  /** 🕐 The JMA publication time (ISO), newest across offices. */
  jmaReportDatetime: string | null;
  /** 🏛️ Per capital index: null while/after the JMA source failed for that office. */
  jma: (DayPair<JmaCompareDay> | null)[];
  /** 🌐 Per model, per capital index: null where the model has no data. */
  models: Record<CompareModelId, (DayPair<ModelCompareDay> | null)[]>;
  /** 🚦 Per-source outcome: false marks the whole column unavailable. */
  sourceOk: { jma: boolean } & Record<CompareModelId, boolean>;
}

// ==========================================
// 🏛️ JMA official forecast parsing
// ==========================================
interface JmaArea {
  area?: { name?: unknown };
  weathers?: unknown;
  pops?: unknown;
  temps?: unknown;
}
interface JmaSeries {
  timeDefines?: unknown;
  areas?: JmaArea[];
}

function strArray(v: unknown): string[] {
  return Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : "")) : [];
}

/** 🏛️ Parse one office file into the capital's two days. The
 * file's top level is an array whose first element is the
 * short-range report (the second is the weekly outlook); a bare
 * report object is also accepted. The weather text comes from
 * the office's primary area (areas[0]); temperatures come from
 * the city point named after the capital (a capital whose
 * office file carries no matching point keeps null temperatures
 * rather than borrowing another city's). Returns null when the
 * payload has no usable series. */
export function parseJmaForecast(json: unknown, city: string): { days: DayPair<JmaCompareDay>; reportDatetime: string | null } | null {
  const report = Array.isArray(json) ? json[0] : json;
  if (!report || typeof report !== "object") return null;
  const root = (report as { timeSeries?: unknown; reportDatetime?: unknown }).timeSeries;
  if (!Array.isArray(root) || root.length < 2) return null;
  const series = root as JmaSeries[];
  const weatherSeries = series[0];
  const weatherDefines = strArray(weatherSeries.timeDefines);
  const weatherArea = weatherSeries.areas?.[0];
  const weathers = strArray(weatherArea?.weathers);
  if (weatherDefines.length === 0 || weathers.length === 0) return null;
  const dates = weatherDefines.slice(0, 2).map((t) => t.slice(0, 10));

  // 🌧️ pops are 6-hour slots: the daily figure is the day's max.
  const popByDate = new Map<string, number>();
  const popSeries = series[1];
  const popDefines = strArray(popSeries?.timeDefines);
  const pops = popSeries?.areas?.[0]?.pops;
  if (Array.isArray(pops)) {
    pops.forEach((v, i) => {
      const date = (popDefines[i] ?? "").slice(0, 10);
      const n = numOrNull(v);
      if (!date || n === null) return;
      const cur = popByDate.get(date);
      if (cur === undefined || n > cur) popByDate.set(date, n);
    });
  }

  // 🌡️ temps pair with their timeDefines: 00:00 = the day's
  // minimum, 09:00 = its maximum. Matched by city point name.
  const tempByDate = new Map<string, { tMin: number | null; tMax: number | null }>();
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

  const day = (i: number): JmaCompareDay => {
    const date = dates[i] ?? "";
    const t = tempByDate.get(date);
    return {
      weather: weathers[i] ? weathers[i].replaceAll("　", " ") : null,
      popMax: popByDate.get(date) ?? null,
      tMin: t?.tMin ?? null,
      tMax: t?.tMax ?? null,
    };
  };
  const reportDatetime = (report as { reportDatetime?: unknown }).reportDatetime;
  return { days: [day(0), day(1)], reportDatetime: typeof reportDatetime === "string" ? reportDatetime : null };
}

// ==========================================
// 🌐 Open-Meteo multi-model parsing
// ==========================================
export function buildModelCompareUrl(points: readonly CapitalPoint[], model: CompareModelId): string {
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

/** 🌐 Parse one model's multi-location response. The API returns
 * an array in request order (a bare object for a single location).
 * The request names exactly one model, so its series arrives
 * under plain keys; suffixed keys (returned when a response does
 * carry them) are preferred when present. */
export function parseModelCompareResponse(json: unknown, model: CompareModelId, count: number): (DayPair<ModelCompareDay> | null)[] {
  const items: unknown[] = Array.isArray(json) ? json : json && typeof json === "object" ? [json] : [];
  const out: (DayPair<ModelCompareDay> | null)[] = [];
  for (let i = 0; i < count; i++) {
    const item = items[i] as { daily?: Record<string, unknown> } | undefined;
    const daily = item?.daily;
    if (!daily || typeof daily !== "object") {
      out.push(null);
      continue;
    }
    const arr = (base: string): unknown[] => {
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
    const day = (k: number): ModelCompareDay => ({
      code: numOrNull(codes[k]),
      tMin: numOrNull(mins[k]),
      tMax: numOrNull(maxs[k]),
      popMax: numOrNull(pops[k]),
    });
    out.push([day(0), day(1)]);
  }
  return out;
}

// ==========================================
// 🏛️ Hub snapshot (A.A.S master dataset `forecast-compare`)
// ==========================================
/** 🌐 The hub snapshot, read through the same-origin master proxy
 * (the proxy attaches the token server-side; see lib/upstream.ts). */
export const FORECAST_COMPARE_MASTER_URL = "/api/a2s/master/forecast-compare";

type SourceKey = "jma" | CompareModelId;
const SOURCE_KEYS: readonly SourceKey[] = ["jma", ...COMPARE_MODEL_IDS];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isNumOrNull(v: unknown): v is number | null {
  return v === null || (typeof v === "number" && Number.isFinite(v));
}

function parseHubJmaDay(v: unknown): JmaCompareDay | null {
  if (!isRecord(v)) return null;
  if (!(typeof v.weather === "string" || v.weather === null)) return null;
  if (!isNumOrNull(v.popMax) || !isNumOrNull(v.tMin) || !isNumOrNull(v.tMax)) return null;
  return { weather: v.weather, popMax: v.popMax, tMin: v.tMin, tMax: v.tMax };
}

function parseHubModelDay(v: unknown): ModelCompareDay | null {
  if (!isRecord(v)) return null;
  if (!isNumOrNull(v.code) || !isNumOrNull(v.tMin) || !isNumOrNull(v.tMax) || !isNumOrNull(v.popMax)) return null;
  return { code: v.code, tMin: v.tMin, tMax: v.tMax, popMax: v.popMax };
}

function parseHubDayPair<T>(v: unknown, parseDay: (d: unknown) => T | null): DayPair<T> | null {
  if (!Array.isArray(v) || v.length !== 2) return null;
  const first = parseDay(v[0]);
  const second = parseDay(v[1]);
  if (first === null || second === null) return null;
  return [first, second];
}

/** 🏛️ Map one hub snapshot (version 1) into the CompareData the
 * page consumes. The hub's per-source arrays are already
 * bosai-shaped (47 entries in capital-table order), so the mapping
 * is a validating copy: every day is rebuilt from its known fields
 * only, and `jma_seamless` keeps its unpublished probability as
 * null. `fetchedAt` is the hub's own fetch time (the newest source
 * success), NOT the time this page read it — the page's 取得時刻
 * must show when the data was actually fetched. Returns null for
 * anything malformed (wrong version, wrong lengths, a day that is
 * neither null nor a well-formed pair, a non-numeric fetchedAt)
 * and for a snapshot in which no source is ready yet; the caller
 * treats null as "fall back to direct fetching". A partially-ready
 * snapshot is NOT malformed: its not-ready sources keep null rows
 * and sourceOk false, like a direct-fetch failure. */
export function parseForecastCompareSnapshot(json: unknown): CompareData | null {
  if (!isRecord(json)) return null;
  if (json.version !== 1) return null;
  if (typeof json.fetchedAt !== "number" || !Number.isFinite(json.fetchedAt)) return null;
  if (!(typeof json.jmaReportDatetime === "string" || json.jmaReportDatetime === null)) return null;

  // 🚦 Readiness: the contract carries it twice (sources.<id>.ready
  // and the bosai-compatible sourceOk flags); either may be the
  // one present, but a present flag must be a boolean, and at
  // least one source must be ready for the snapshot to be usable.
  const sources = isRecord(json.sources) ? json.sources : null;
  const sourceOkRaw = isRecord(json.sourceOk) ? json.sourceOk : null;
  if (!sources && !sourceOkRaw) return null;
  const sourceOk = {} as CompareData["sourceOk"];
  let anyReady = false;
  for (const key of SOURCE_KEYS) {
    let ready: boolean | null = null;
    if (sourceOkRaw) {
      if (typeof sourceOkRaw[key] !== "boolean") return null;
      ready = sourceOkRaw[key] as boolean;
    }
    const status = sources?.[key];
    if (status !== undefined) {
      if (!isRecord(status) || typeof status.ready !== "boolean") return null;
      if (ready !== null && ready !== status.ready) return null;
      ready = status.ready;
    }
    if (ready === null) return null;
    sourceOk[key] = ready;
    if (ready) anyReady = true;
  }
  if (!anyReady) return null;

  // 📍 The capital table rides along in capital-table order; a
  // snapshot whose table does not match this page's own list is
  // not the dataset the contract promises.
  if (!Array.isArray(json.capitals) || json.capitals.length !== FORECAST_CAPITALS.length) return null;
  for (let i = 0; i < FORECAST_CAPITALS.length; i++) {
    const cap = json.capitals[i];
    if (!isRecord(cap) || cap.city !== FORECAST_CAPITALS[i].city || cap.office !== FORECAST_CAPITALS[i].office) {
      return null;
    }
  }

  if (!Array.isArray(json.jma) || json.jma.length !== FORECAST_CAPITALS.length) return null;
  const jma: CompareData["jma"] = [];
  for (const entry of json.jma) {
    if (entry === null) {
      jma.push(null);
      continue;
    }
    const days = parseHubDayPair(entry, parseHubJmaDay);
    if (days === null) return null;
    jma.push(days);
  }

  if (!isRecord(json.models)) return null;
  const models = {} as CompareData["models"];
  for (const model of COMPARE_MODEL_IDS) {
    const rows = json.models[model];
    if (!Array.isArray(rows) || rows.length !== FORECAST_CAPITALS.length) return null;
    const parsed: (DayPair<ModelCompareDay> | null)[] = [];
    for (const entry of rows) {
      if (entry === null) {
        parsed.push(null);
        continue;
      }
      const days = parseHubDayPair(entry, parseHubModelDay);
      if (days === null) return null;
      parsed.push(days);
    }
    models[model] = parsed;
  }

  return {
    fetchedAt: json.fetchedAt,
    jmaReportDatetime: json.jmaReportDatetime,
    jma,
    models,
    sourceOk,
  };
}

/** 🏛️ Fetch the hub snapshot through the master proxy. Never
 * rejects: an unreachable hub, any HTTP error (the hub answers
 * 503 master_unavailable while no source has ever succeeded) and
 * a malformed or not-ready payload all come back as null. */
export async function fetchHubCompareData(): Promise<CompareData | null> {
  try {
    const json = await fetchJson(FORECAST_COMPARE_MASTER_URL, 15_000);
    return parseForecastCompareSnapshot(json);
  } catch {
    return null;
  }
}

// ==========================================
// 🔄 Fetching (per source, never rejecting)
// ==========================================
const CHUNK_SIZE = 12;
const CHUNK_PAUSE_MS = 400;
const OFFICE_CONCURRENCY = 6;

function emptyCompareData(now: number): CompareData {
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

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 🏛️ Fetch every office file once (several capitals can share
 * an office in principle; today the mapping is 1:1) with bounded
 * concurrency, and fill the JMA column of `data` in place. */
export async function fetchJmaInto(data: CompareData): Promise<void> {
  const offices = [...new Set(FORECAST_CAPITALS.map((c) => c.office))];
  let next = 0;
  let anyOk = false;
  const worker = async () => {
    while (next < offices.length) {
      const office = offices[next++];
      try {
        const json = await fetchJson(JMA_FORECAST_URL(office), 15_000);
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
      } catch {
        // 📌 This office's capitals keep null (column cells show a dash).
      }
    }
  };
  await Promise.all(Array.from({ length: OFFICE_CONCURRENCY }, () => worker()));
  data.sourceOk.jma = anyOk;
}

/** 🌐 Fetch one model for all capitals, chunked and sequential
 * to stay inside the free tier's rate limits. A failed chunk
 * leaves its points null; the source counts as available when
 * at least one chunk returned data. */
export async function fetchModelInto(data: CompareData, model: CompareModelId): Promise<void> {
  let anyOk = false;
  for (let start = 0; start < FORECAST_CAPITALS.length; start += CHUNK_SIZE) {
    const chunk = FORECAST_CAPITALS.slice(start, start + CHUNK_SIZE);
    try {
      const json = await fetchJson(buildModelCompareUrl(chunk, model), 20_000);
      const parsed = parseModelCompareResponse(json, model, chunk.length);
      parsed.forEach((days, j) => {
        if (days) {
          data.models[model][start + j] = days;
          anyOk = true;
        }
      });
    } catch {
      // 📌 This chunk's points keep null.
    }
    if (start + CHUNK_SIZE < FORECAST_CAPITALS.length) await pause(CHUNK_PAUSE_MS);
  }
  data.sourceOk[model] = anyOk;
}

/** 🔄 Fetch the comparison, hub-first: a usable hub snapshot is
 * returned as-is (its own fetchedAt intact, one `onUpdate` per
 * source so the page's landed state matches a direct fetch).
 * Anything else — hub unreachable, HTTP error, malformed or
 * not-ready snapshot — falls back to fetching all sources
 * directly and independently; that promise resolves once every
 * source has settled (successfully or not) and `onUpdate` fires
 * after each source lands (with the source key) so the page can
 * render progressively. Never rejects. */
export async function fetchCompareData(
  onUpdate?: (data: CompareData, source: "jma" | CompareModelId) => void
): Promise<CompareData> {
  const hub = await fetchHubCompareData();
  if (hub) {
    for (const key of SOURCE_KEYS) onUpdate?.({ ...hub }, key);
    return hub;
  }
  const data = emptyCompareData(Date.now());
  const jobs: Promise<void>[] = [
    fetchJmaInto(data).then(() => onUpdate?.({ ...data }, "jma")),
    ...COMPARE_MODEL_IDS.map((m) => fetchModelInto(data, m).then(() => onUpdate?.({ ...data }, m))),
  ];
  await Promise.all(jobs);
  data.fetchedAt = Date.now();
  return data;
}

// ==========================================
// 💾 Client-side cache (sessionStorage, 30 minutes)
// ==========================================
export const COMPARE_CACHE_KEY = "bosai-forecast-compare-v1";
export const COMPARE_CACHE_TTL_MS = 30 * 60_000;

/** 💾 A cache entry is usable only while younger than the TTL
 * and shaped like a CompareData for the current capital list. */
export function parseCompareCache(text: string | null, nowMs: number): CompareData | null {
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as CompareData;
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.fetchedAt !== "number" || nowMs - parsed.fetchedAt > COMPARE_CACHE_TTL_MS) return null;
    if (!Array.isArray(parsed.jma) || parsed.jma.length !== FORECAST_CAPITALS.length) return null;
    if (!parsed.models || !parsed.sourceOk) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function serializeCompareCache(data: CompareData): string {
  return JSON.stringify(data);
}

// ==========================================
// 🏷️ Cell labels
// ==========================================
/** 🌡️ "11°/20°" with a dash for a missing side; both missing is
 * just the dash. Values are rounded to whole degrees (the table
 * compares sources, it does not need tenths). */
export function tempRangeLabel(tMin: number | null, tMax: number | null): string {
  if (tMin === null && tMax === null) return "―";
  const f = (v: number | null) => (v === null ? "―" : `${Math.round(v)}°`);
  return `${f(tMin)}/${f(tMax)}`;
}

/** 🌧️ "降水確率 60%" — or the dash form when the source does not
 * publish a probability (never a borrowed value). */
export function popLabel(popMax: number | null): string {
  return popMax === null ? "降水確率 ―" : `降水確率 ${Math.round(popMax)}%`;
}
