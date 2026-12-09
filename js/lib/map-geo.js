// ==========================================
// 📐 地図の座標計算
// タイル・投影・縮尺など、地図の幾何計算を担う。
// ==========================================

const MAP_TILE_SIZE = 256;
const MAP_TILE_URL = "https://cyberjapandata.gsi.go.jp/xyz/pale";
const MAP_TILE_URL_OSM = "https://tile.openstreetmap.org";
const GSI_COVERAGE = { latMin: 20, latMax: 46, lonMin: 122, lonMax: 150 };
function tileSourceForView(view, w, h) {
  const centerLon = worldXToLon(view.left + w / 2, view.zoom);
  const centerLat = worldYToLat(view.top + h / 2, view.zoom);
  const inside =
    centerLat >= GSI_COVERAGE.latMin &&
    centerLat <= GSI_COVERAGE.latMax &&
    centerLon >= GSI_COVERAGE.lonMin &&
    centerLon <= GSI_COVERAGE.lonMax;
  return inside ? "gsi" : "osm";
}
function tileUrlFor(source, zoom, tx, ty) {
  const base = source === "osm" ? MAP_TILE_URL_OSM : MAP_TILE_URL;
  return `${base}/${zoom}/${tx}/${ty}.png`;
}
function mapCreditForSource(credit, source) {
  if (source === "gsi") return credit;
  if (credit.includes("\u5730\u56F3: \u56FD\u571F\u5730\u7406\u9662")) {
    return credit.replace(
      "\u5730\u56F3: \u56FD\u571F\u5730\u7406\u9662",
      "\u5730\u56F3: \xA9 OpenStreetMap contributors",
    );
  }
  return `\u5730\u56F3: \xA9 OpenStreetMap contributors / ${credit}`;
}
const MAP_SEA_COLOR = "#bed2ff";
const MAP_TILE_ZOOM_FALLBACK_STEPS = 2;
const MAP_MIN_ZOOM = 5;
const MAP_MAX_ZOOM = 9;
const MAP_MIN_LAT_SPAN = 0.8;
const MAP_MIN_LON_SPAN = 1;
const MAP_VIEW_MARGIN = 22;
const INSET_W = 330;
const INSET_H = 250;
const INSET_MARGIN = 12;
const INSET_SNAP = 128;
const INSET_LABEL_SW = "\u6C96\u7E04\u30FB\u5944\u7F8E\u5730\u65B9";
const INSET_LABEL_OG = "\u5C0F\u7B20\u539F\u30FB\u4F0A\u8C46\u8AF8\u5CF6";
const REPORT_W = 1280;
const REPORT_H = 720;
const REPORT_MAP_W = 960;
const REPORT_PANEL_X = 960;
const REPORT_PANEL_W = 320;
const JAPAN_EXTENT = { latMin: 24, latMax: 46, lonMin: 124, lonMax: 146.5 };
const OVERVIEW_ZOOM = 4;
const MAP_SCALE_COLORS = {
  10: "#9e9e9e",
  20: "#1e88e5",
  30: "#43a047",
  40: "#fdd835",
  45: "#fb8c00",
  50: "#e53935",
  55: "#c2185b",
  60: "#8e24aa",
  70: "#6a1b9a",
};
const MAP_SCALE_ORDER = [10, 20, 30, 40, 45, 50, 55, 60, 70];
const MAP_SCALE_LABELS = { 10: "1", 20: "2", 30: "3", 40: "4", 45: "5-", 50: "5+", 55: "6-", 60: "6+", 70: "7" };
function mapScaleLabel(scale) {
  if (!Number.isFinite(scale) || scale <= 0) return "\u4E0D\u660E";
  return MAP_SCALE_LABELS[scale] ?? String(scale);
}
function mapScaleColor(scale) {
  if (MAP_SCALE_COLORS[scale]) return MAP_SCALE_COLORS[scale];
  let best = MAP_SCALE_COLORS[10];
  for (const s of MAP_SCALE_ORDER) if (scale >= s) best = MAP_SCALE_COLORS[s];
  return best;
}
function mapScaleRadius(scale) {
  if (scale >= 45) return 16;
  if (scale >= 30) return 13;
  return 11;
}
function useMagnitudeHero(record) {
  return (
    !!record &&
    record.foreign === true &&
    (record.maxScale ?? 0) < 0 &&
    record.magnitude !== null &&
    record.magnitude !== void 0
  );
}
const PANEL_OVERVIEW_RECT = {
  x: REPORT_PANEL_X + 18,
  y: REPORT_H - 190,
  w: 284,
  h: 160,
};
const EEW_PANEL_LEGEND_H = 54;
const TSUNAMI_PANEL_LEGEND_H = 99;
const PANEL_LEGEND_GAP = 14;
function panelLegendTop(itemsEndY) {
  return itemsEndY + PANEL_LEGEND_GAP;
}
const PANEL_VALUE_MIN_FONT_SIZE = 13;
function fitFontSizeToWidth(measure, text, baseSize, maxWidth, minSize = PANEL_VALUE_MIN_FONT_SIZE) {
  for (let size = baseSize; size > minSize; size--) {
    if (measure(text, size) <= maxWidth) return size;
  }
  return minSize;
}
function ellipsizeToWidth(measure, text, size, maxWidth) {
  if (measure(text, size) <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && measure(`${t}\u2026`, size) > maxWidth) t = t.slice(0, -1);
  return t === text ? text : `${t}\u2026`;
}
function lonToWorldX(lon, zoom) {
  return ((lon + 180) / 360) * MAP_TILE_SIZE * 2 ** zoom;
}
function latToWorldY(lat, zoom) {
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
  const rad = (clamped * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * MAP_TILE_SIZE * 2 ** zoom;
}
function worldXToLon(x, zoom) {
  return (x / (MAP_TILE_SIZE * 2 ** zoom)) * 360 - 180;
}
function worldYToLat(y, zoom) {
  const n = Math.PI - (2 * Math.PI * y) / (MAP_TILE_SIZE * 2 ** zoom);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}
function isValidCoord(lat, lon) {
  return (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}
function computeMapView(
  coords,
  vpW,
  vpH,
  snap = MAP_TILE_SIZE,
  allowFreeOrigin = false,
  maxZoom = MAP_MAX_ZOOM,
  minSpan = null,
) {
  const minLatSpan = minSpan?.lat ?? MAP_MIN_LAT_SPAN;
  const minLonSpan = minSpan?.lon ?? MAP_MIN_LON_SPAN;
  const lats = coords.map((c) => c.lat);
  const lons = coords.map((c) => c.lon);
  let latMin = Math.min(...lats);
  let latMax = Math.max(...lats);
  let lonMin = Math.min(...lons);
  let lonMax = Math.max(...lons);
  if (latMax - latMin < minLatSpan) {
    const c = (latMin + latMax) / 2;
    latMin = c - minLatSpan / 2;
    latMax = c + minLatSpan / 2;
  }
  if (lonMax - lonMin < minLonSpan) {
    const c = (lonMin + lonMax) / 2;
    lonMin = c - minLonSpan / 2;
    lonMax = c + minLonSpan / 2;
  }
  const fits = (zoom, left, top) =>
    coords.every((c) => {
      const x = lonToWorldX(c.lon, zoom) - left;
      const y = latToWorldY(c.lat, zoom) - top;
      return x >= MAP_VIEW_MARGIN && x <= vpW - MAP_VIEW_MARGIN && y >= MAP_VIEW_MARGIN && y <= vpH - MAP_VIEW_MARGIN;
    });
  for (let z2 = maxZoom; z2 >= MAP_MIN_ZOOM; z2--) {
    const cx2 = (lonToWorldX(lonMin, z2) + lonToWorldX(lonMax, z2)) / 2;
    const cy2 = (latToWorldY(latMin, z2) + latToWorldY(latMax, z2)) / 2;
    const baseLeft = Math.floor((cx2 - vpW / 2) / snap) * snap;
    const baseTop = Math.floor((cy2 - vpH / 2) / snap) * snap;
    for (const left of [baseLeft, baseLeft + snap]) {
      for (const top of [baseTop, baseTop + snap]) {
        if (fits(z2, left, top)) return { zoom: z2, left, top };
      }
    }
  }
  if (allowFreeOrigin) {
    for (let z2 = maxZoom; z2 >= MAP_MIN_ZOOM; z2--) {
      const cx2 = (lonToWorldX(lonMin, z2) + lonToWorldX(lonMax, z2)) / 2;
      const cy2 = (latToWorldY(latMin, z2) + latToWorldY(latMax, z2)) / 2;
      const left = cx2 - vpW / 2;
      const top = cy2 - vpH / 2;
      if (fits(z2, left, top)) return { zoom: z2, left, top };
    }
  }
  const z = MAP_MIN_ZOOM;
  const cx = (lonToWorldX(lonMin, z) + lonToWorldX(lonMax, z)) / 2;
  const cy = (latToWorldY(latMin, z) + latToWorldY(latMax, z)) / 2;
  return {
    zoom: z,
    left: Math.floor((cx - vpW / 2) / snap) * snap,
    top: Math.floor((cy - vpH / 2) / snap) * snap,
  };
}
function quakeMapRenderable(points, hypo) {
  return points.length > 0 || hypo !== null;
}
function tileJobsForView(view, w, h) {
  const tileX0 = Math.floor(view.left / MAP_TILE_SIZE);
  const tileY0 = Math.floor(view.top / MAP_TILE_SIZE);
  const offX = view.left - tileX0 * MAP_TILE_SIZE;
  const offY = view.top - tileY0 * MAP_TILE_SIZE;
  const jobs = [];
  for (let dx = 0; dx * MAP_TILE_SIZE < w + offX; dx++) {
    for (let dy = 0; dy * MAP_TILE_SIZE < h + offY; dy++) {
      jobs.push({ tx: tileX0 + dx, ty: tileY0 + dy });
    }
  }
  return jobs;
}
const SW_LAT_MAX = 31.5;
const SW_LON_MAX = 132;
const OG_LAT_MAX = 33.5;
const OG_LON_MIN = 139.5;
function remoteRegionOf(lat, lon) {
  if (lat < SW_LAT_MAX && lon < SW_LON_MAX) return "southwest";
  if (lat < OG_LAT_MAX && lon >= OG_LON_MIN) return "ogasawara";
  return null;
}
function isRemoteCoord(lat, lon) {
  return remoteRegionOf(lat, lon) !== null;
}
function splitRemotePoints(items) {
  const main = [];
  const southwest = [];
  const ogasawara = [];
  for (const i of items) {
    const region = remoteRegionOf(i.lat, i.lon);
    if (region === "southwest") southwest.push(i);
    else if (region === "ogasawara") ogasawara.push(i);
    else main.push(i);
  }
  if (main.length === 0) {
    return { main: [...items], southwest: [], ogasawara: [] };
  }
  return { main, southwest, ogasawara };
}
function rectOverlapArea(a, b, pad = 0) {
  const w = Math.min(a.x + a.w + pad, b.x + b.w) - Math.max(a.x - pad, b.x);
  const h = Math.min(a.y + a.h + pad, b.y + b.h) - Math.max(a.y - pad, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}
function chooseLabelRect(anchor, size, gap, occupied, bounds) {
  const clamp = (r) => ({
    x: Math.max(bounds.x + 2, Math.min(r.x, bounds.x + bounds.w - size.w - 2)),
    y: Math.max(bounds.y + 2, Math.min(r.y, bounds.y + bounds.h - size.h - 2)),
    w: size.w,
    h: size.h,
  });
  const candidates = [
    clamp({ x: anchor.x - size.w / 2, y: anchor.y - gap - size.h, w: size.w, h: size.h }),
    // ⬆️ 上
    clamp({ x: anchor.x - size.w / 2, y: anchor.y + gap, w: size.w, h: size.h }),
    // ⬇️ 下
    clamp({ x: anchor.x + gap, y: anchor.y - size.h / 2, w: size.w, h: size.h }),
    // ➡️ 右
    clamp({ x: anchor.x - gap - size.w, y: anchor.y - size.h / 2, w: size.w, h: size.h }),
    // ⬅️ 左
  ];
  let best = candidates[0];
  let bestArea = Infinity;
  for (const c of candidates) {
    const area = occupied.reduce((sum, o) => sum + rectOverlapArea(c, o, 2), 0);
    if (area === 0) return c;
    if (area < bestArea) {
      bestArea = area;
      best = c;
    }
  }
  return best;
}
function chooseInsetRect(
  obstacles,
  preference = "bottomLeft",
  blocked = [],
  mapRect = { x: 88, y: 64, w: 1024, h: 768 },
) {
  const yBottom = mapRect.y + mapRect.h - INSET_MARGIN - INSET_H;
  const yTop = mapRect.y + INSET_MARGIN;
  const xLeft = mapRect.x + INSET_MARGIN;
  const xRight = mapRect.x + mapRect.w - INSET_MARGIN - INSET_W;
  const corners = {
    bottomLeft: { x: xLeft, y: yBottom, w: INSET_W, h: INSET_H },
    bottomRight: { x: xRight, y: yBottom, w: INSET_W, h: INSET_H },
    topRight: { x: xRight, y: yTop, w: INSET_W, h: INSET_H },
    topLeft: { x: xLeft, y: yTop, w: INSET_W, h: INSET_H },
  };
  const order =
    preference === "bottomRight"
      ? [corners.bottomRight, corners.bottomLeft, corners.topRight, corners.topLeft]
      : [corners.bottomLeft, corners.bottomRight, corners.topRight, corners.topLeft];
  const overlapsRect = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const free = order.filter((c) => !blocked.some((b) => overlapsRect(c, b)));
  const candidates = free.length > 0 ? free : order;
  const maxScale = obstacles.reduce((m, o) => Math.max(m, o.scale), -Infinity);
  const hidden = (rect, o) =>
    o.x + o.r > rect.x && o.x - o.r < rect.x + rect.w && o.y + o.r > rect.y && o.y - o.r < rect.y + rect.h;
  let best = candidates[0];
  let bestKey = null;
  for (const c of candidates) {
    const hs = obstacles.filter((o) => hidden(c, o));
    const key = [hs.some((o) => o.scale === maxScale) ? 1 : 0, hs.length];
    if (bestKey === null || key[0] < bestKey[0] || (key[0] === bestKey[0] && key[1] < bestKey[1])) {
      best = c;
      bestKey = key;
    }
  }
  return best;
}
export {
  EEW_PANEL_LEGEND_H,
  GSI_COVERAGE,
  INSET_H,
  INSET_LABEL_OG,
  INSET_LABEL_SW,
  INSET_MARGIN,
  INSET_SNAP,
  INSET_W,
  JAPAN_EXTENT,
  MAP_MAX_ZOOM,
  MAP_MIN_LAT_SPAN,
  MAP_MIN_LON_SPAN,
  MAP_MIN_ZOOM,
  MAP_SCALE_COLORS,
  MAP_SCALE_LABELS,
  MAP_SCALE_ORDER,
  MAP_SEA_COLOR,
  MAP_TILE_SIZE,
  MAP_TILE_URL,
  MAP_TILE_URL_OSM,
  MAP_TILE_ZOOM_FALLBACK_STEPS,
  MAP_VIEW_MARGIN,
  OG_LAT_MAX,
  OG_LON_MIN,
  OVERVIEW_ZOOM,
  PANEL_LEGEND_GAP,
  PANEL_OVERVIEW_RECT,
  PANEL_VALUE_MIN_FONT_SIZE,
  REPORT_H,
  REPORT_MAP_W,
  REPORT_PANEL_W,
  REPORT_PANEL_X,
  REPORT_W,
  SW_LAT_MAX,
  SW_LON_MAX,
  TSUNAMI_PANEL_LEGEND_H,
  chooseInsetRect,
  chooseLabelRect,
  computeMapView,
  ellipsizeToWidth,
  fitFontSizeToWidth,
  isRemoteCoord,
  isValidCoord,
  latToWorldY,
  lonToWorldX,
  mapCreditForSource,
  mapScaleColor,
  mapScaleLabel,
  mapScaleRadius,
  panelLegendTop,
  quakeMapRenderable,
  rectOverlapArea,
  remoteRegionOf,
  splitRemotePoints,
  tileJobsForView,
  tileSourceForView,
  tileUrlFor,
  useMagnitudeHero,
  worldXToLon,
  worldYToLat,
};
