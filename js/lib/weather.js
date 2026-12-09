// ==========================================
// 🌦️ 天気予報の取得と整形
// Open-Meteo の予報を取得して画面用に整え、雨雲レーダーの
// タイルURLも作る。
// ==========================================

import {
  fetchJson,
  FORECAST_MODELS,
  FORECAST_URL,
  JMA_NOWCAST_TARGET_TIMES,
  JMA_NOWCAST_TILE_URL,
  numOrNull,
  parseNowcastTargets,
} from "./core.js";
import { latToWorldY, lonToWorldX, MAP_SEA_COLOR, MAP_TILE_SIZE, MAP_TILE_URL } from "./map-geo.js";
const DEFAULT_WEATHER_POINT = { name: "\u6771\u4EAC", lat: 35.6812, lon: 139.7671 };
function buildForecastUrl(lat, lon) {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    models: FORECAST_MODELS,
    current: "temperature_2m,weather_code,wind_speed_10m,wind_direction_10m,precipitation",
    hourly: "temperature_2m,weather_code,precipitation_probability",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "Asia/Tokyo",
    forecast_days: "7",
  });
  return `${FORECAST_URL}?${params.toString()}`;
}
function modelValue(obj, base, model) {
  if (!obj || typeof obj !== "object") return null;
  const v = obj[`${base}_${model}`];
  return v === void 0 ? null : v;
}
function modelArray(obj, base, model) {
  const v = modelValue(obj, base, model);
  return Array.isArray(v) ? v : null;
}
function parseForecastResponse(json) {
  if (!json || typeof json !== "object") return null;
  const root = json;
  const cur = root.current ?? {};
  const hourly = root.hourly ?? {};
  const daily = root.daily ?? {};
  const currentValue = (base) => modelValue(cur, base, "jma_seamless") ?? (cur[base] === void 0 ? null : cur[base]);
  const current = {
    time: typeof cur.time === "string" ? cur.time : null,
    temp: numOrNull(currentValue("temperature_2m")),
    code: numOrNull(currentValue("weather_code")),
    windSpeed: numOrNull(currentValue("wind_speed_10m")),
    windDirDeg: numOrNull(currentValue("wind_direction_10m")),
    precip: numOrNull(currentValue("precipitation")),
  };
  const hTimes = Array.isArray(hourly.time) ? hourly.time : [];
  const hTemps = modelArray(hourly, "temperature_2m", "jma_seamless") ?? [];
  const hCodes = modelArray(hourly, "weather_code", "jma_seamless") ?? [];
  const hPops = modelArray(hourly, "precipitation_probability", "ecmwf_ifs025") ?? [];
  const hours = hTimes.map((t, i) => ({
    time: String(t),
    temp: numOrNull(hTemps[i]),
    code: numOrNull(hCodes[i]),
    pop: numOrNull(hPops[i]),
  }));
  const dTimes = Array.isArray(daily.time) ? daily.time : [];
  const dCodes = modelArray(daily, "weather_code", "jma_seamless") ?? [];
  const dMax = modelArray(daily, "temperature_2m_max", "jma_seamless") ?? [];
  const dMin = modelArray(daily, "temperature_2m_min", "jma_seamless") ?? [];
  const dPops = modelArray(daily, "precipitation_probability_max", "ecmwf_ifs025") ?? [];
  const days = dTimes.map((t, i) => ({
    date: String(t),
    code: numOrNull(dCodes[i]),
    tMax: numOrNull(dMax[i]),
    tMin: numOrNull(dMin[i]),
    popMax: numOrNull(dPops[i]),
  }));
  return { current, hours, days };
}
async function fetchForecast(lat, lon) {
  const json = await fetchJson(buildForecastUrl(lat, lon), 12e3);
  return parseForecastResponse(json);
}
async function fetchForecastSafe(lat, lon) {
  try {
    return await fetchForecast(lat, lon);
  } catch {
    return null;
  }
}
const RADAR_ZOOM = 7;
const RADAR_W = 640;
const RADAR_H = 480;
const TILE_TIMEOUT_MS = 6e3;
const RADAR_FONT = '"Noto Sans JP", "Hiragino Kaku Gothic ProN", sans-serif';
async function fetchNowcastTargets() {
  const json = await fetchJson(JMA_NOWCAST_TARGET_TIMES, 1e4);
  return parseNowcastTargets(json);
}
function nowcastTileUrl(basetime, validtime, z, x, y) {
  return JMA_NOWCAST_TILE_URL.replace("{basetime}", basetime)
    .replace("{validtime}", validtime)
    .replace("{z}", String(z))
    .replace("{x}", String(x))
    .replace("{y}", String(y));
}
function loadImageWithTimeout(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), TILE_TIMEOUT_MS);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}
async function drawRadar(canvas, lat, lon, target) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return target;
  canvas.width = RADAR_W;
  canvas.height = RADAR_H;
  ctx.fillStyle = MAP_SEA_COLOR;
  ctx.fillRect(0, 0, RADAR_W, RADAR_H);
  const z = RADAR_ZOOM;
  const cx = lonToWorldX(lon, z);
  const cy = latToWorldY(lat, z);
  const left = Math.round(cx - RADAR_W / 2);
  const top = Math.round(cy - RADAR_H / 2);
  const tx0 = Math.floor(left / MAP_TILE_SIZE);
  const tx1 = Math.floor((left + RADAR_W) / MAP_TILE_SIZE);
  const ty0 = Math.floor(top / MAP_TILE_SIZE);
  const ty1 = Math.floor((top + RADAR_H) / MAP_TILE_SIZE);
  const jobs = [];
  for (let tx = tx0; tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) jobs.push({ tx, ty });
  const baseTiles = await Promise.all(
    jobs.map((j) => loadImageWithTimeout(`${MAP_TILE_URL}/${z}/${j.tx}/${j.ty}.png`)),
  );
  baseTiles.forEach((img, i) => {
    if (!img) return;
    const j = jobs[i];
    ctx.drawImage(img, j.tx * MAP_TILE_SIZE - left, j.ty * MAP_TILE_SIZE - top);
  });
  if (target) {
    const overlay = await Promise.all(
      jobs.map((j) => loadImageWithTimeout(nowcastTileUrl(target.basetime, target.validtime, z, j.tx, j.ty))),
    );
    ctx.save();
    ctx.globalAlpha = 0.8;
    overlay.forEach((img, i) => {
      if (!img) return;
      const j = jobs[i];
      ctx.drawImage(img, j.tx * MAP_TILE_SIZE - left, j.ty * MAP_TILE_SIZE - top);
    });
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(RADAR_W / 2, RADAR_H / 2, 6, 0, Math.PI * 2);
  ctx.fillStyle = "#e53935";
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = `11px ${RADAR_FONT}`;
  ctx.fillStyle = "rgba(10, 16, 24, 0.72)";
  const credit =
    "\u5730\u56F3: \u56FD\u571F\u5730\u7406\u9662 / \u96E8\u96F2: \u6C17\u8C61\u5E81\u30CA\u30A6\u30AD\u30E3\u30B9\u30C8";
  ctx.fillRect(6, RADAR_H - 22, ctx.measureText(credit).width + 12, 17);
  ctx.fillStyle = "#eceff1";
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText(credit, 12, RADAR_H - 7);
  return target;
}
export {
  DEFAULT_WEATHER_POINT,
  RADAR_H,
  RADAR_W,
  RADAR_ZOOM,
  buildForecastUrl,
  drawRadar,
  fetchForecast,
  fetchForecastSafe,
  fetchNowcastTargets,
  nowcastTileUrl,
  parseForecastResponse,
};
