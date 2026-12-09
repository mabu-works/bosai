// ==========================================
// 🎨 地図の描画
// キャンバスへ地図タイル、震源・観測点、ラベルを描く。
// ==========================================

import { quakeMapCredit } from "./attribution.js";
import {
  coordLabel,
  depthLabel,
  GRADE_RANK,
  parseJstTime,
  strongestTsunamiArea,
  tsunamiKindTerm,
  tsunamiDisplayGrade,
  tsunamiGradeLabel,
} from "./core.js";
import { regionLabel } from "./regions.js";
import { eewCoreName } from "./map-data.js";
import {
  chooseInsetRect,
  chooseLabelRect,
  computeMapView,
  ellipsizeToWidth,
  fitFontSizeToWidth,
  INSET_H,
  INSET_LABEL_OG,
  INSET_LABEL_SW,
  INSET_SNAP,
  INSET_W,
  isValidCoord,
  JAPAN_EXTENT,
  latToWorldY,
  lonToWorldX,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  MAP_SCALE_COLORS,
  MAP_SCALE_ORDER,
  MAP_SEA_COLOR,
  MAP_TILE_SIZE,
  MAP_TILE_ZOOM_FALLBACK_STEPS,
  mapCreditForSource,
  mapScaleColor,
  mapScaleLabel,
  mapScaleRadius,
  OVERVIEW_ZOOM,
  PANEL_OVERVIEW_RECT,
  panelLegendTop,
  quakeMapRenderable,
  rectOverlapArea,
  REPORT_H,
  REPORT_MAP_W,
  REPORT_PANEL_W,
  REPORT_PANEL_X,
  REPORT_W,
  splitRemotePoints,
  tileJobsForView,
  useMagnitudeHero,
  tileSourceForView,
  tileUrlFor,
  worldXToLon,
  worldYToLat,
} from "./map-geo.js";
const MAP_FONT = '"Noto Sans JP", "Hiragino Kaku Gothic ProN", sans-serif';
const MAP_TILE_TIMEOUT_MS = 6e3;
function makeCanvas(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas;
}
const tileImageCache = /* @__PURE__ */ new Map();
function fetchTileImage(source, zoom, tx, ty) {
  const max = 2 ** zoom;
  if (tx < 0 || ty < 0 || tx >= max || ty >= max) return Promise.resolve(null);
  const key = `${source}/${zoom}/${tx}/${ty}`;
  if (!tileImageCache.has(key)) {
    tileImageCache.set(
      key,
      new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        const timer = setTimeout(() => resolve(null), MAP_TILE_TIMEOUT_MS);
        img.onload = () => {
          clearTimeout(timer);
          resolve(img);
        };
        img.onerror = () => {
          clearTimeout(timer);
          resolve(null);
        };
        img.src = tileUrlFor(source, zoom, tx, ty);
      }),
    );
  }
  return tileImageCache.get(key);
}
function fetchTilesForView(view, w, h) {
  const source = tileSourceForView(view, w, h);
  const jobs = tileJobsForView(view, w, h);
  return Promise.all(jobs.map((j) => fetchTileImage(source, view.zoom, j.tx, j.ty))).then((tiles) => ({ jobs, tiles }));
}
function drawInkCenteredText(ctx, text, cx, cy) {
  const prevAlign = ctx.textAlign;
  const prevBaseline = ctx.textBaseline;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const m = ctx.measureText(text);
  const inkW = m.actualBoundingBoxRight - m.actualBoundingBoxLeft;
  const inkH = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  if (Number.isFinite(inkW) && Number.isFinite(inkH) && inkH > 0) {
    const dx = cx - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
    const dy = cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    ctx.fillText(text, dx, dy);
  } else {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, cx, cy);
  }
  ctx.textAlign = prevAlign;
  ctx.textBaseline = prevBaseline;
}
const LABEL_FONT = `bold 15px ${MAP_FONT}`;
const LABEL_H = 24;
const LABEL_PAD_X = 7;
function measureLabel(ctx, text) {
  ctx.font = LABEL_FONT;
  return { w: ctx.measureText(text).width + LABEL_PAD_X * 2, h: LABEL_H };
}
function drawLabelRect(ctx, rect, text, opts = {}) {
  ctx.fillStyle = opts.bg ?? "rgba(10, 16, 24, 0.82)";
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 5);
  ctx.fill();
  ctx.font = LABEL_FONT;
  ctx.fillStyle = opts.fg ?? "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, rect.x + LABEL_PAD_X, rect.y + rect.h / 2 + 1);
}
function drawHypoMark(ctx, x, y) {
  const s = 13;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x - s, y - s);
  ctx.lineTo(x + s, y + s);
  ctx.moveTo(x + s, y - s);
  ctx.lineTo(x - s, y + s);
  ctx.stroke();
  ctx.strokeStyle = "#d32f2f";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(x - s, y - s);
  ctx.lineTo(x + s, y + s);
  ctx.moveTo(x + s, y - s);
  ctx.lineTo(x - s, y + s);
  ctx.stroke();
}
function drawFallbackBackground(ctx, region, toPx, view, drawJpBox) {
  ctx.fillStyle = "#0b1d33";
  ctx.fillRect(region.ox, region.oy, region.w, region.h);
  if (drawJpBox) {
    const jp = { latMin: 30.9, latMax: 45.6, lonMin: 129, lonMax: 146 };
    const a = toPx(jp.latMax, jp.lonMin);
    const b = toPx(jp.latMin, jp.lonMax);
    const x1 = Math.max(a.x, region.ox);
    const y1 = Math.max(a.y, region.oy);
    const x2 = Math.min(b.x, region.ox + region.w);
    const y2 = Math.min(b.y, region.oy + region.h);
    if (x2 > x1 && y2 > y1) {
      ctx.fillStyle = "rgba(120, 170, 220, 0.10)";
      ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
      ctx.strokeStyle = "rgba(120, 170, 220, 0.35)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
    }
  }
  ctx.strokeStyle = "rgba(160, 200, 240, 0.25)";
  ctx.fillStyle = "rgba(200, 225, 250, 0.75)";
  ctx.font = `11px ${MAP_FONT}`;
  ctx.lineWidth = 1;
  for (let lon = Math.ceil(view.lonMin); lon <= Math.floor(view.lonMax); lon++) {
    const { x } = toPx(0, lon);
    ctx.beginPath();
    ctx.moveTo(x, region.oy);
    ctx.lineTo(x, region.oy + region.h);
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`${lon}\xB0E`, x + 3, region.oy + 3);
  }
  for (let lat = Math.ceil(view.latMin); lat <= Math.floor(view.latMax); lat++) {
    const { y } = toPx(lat, 0);
    ctx.beginPath();
    ctx.moveTo(region.ox, y);
    ctx.lineTo(region.ox + region.w, y);
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(`${lat}\xB0N`, region.ox + 3, y - 2);
  }
}
function regionToPx(region, view) {
  return (lat, lon) => ({
    x: region.ox + (lonToWorldX(lon, view.zoom) - view.left),
    y: region.oy + (latToWorldY(lat, view.zoom) - view.top),
  });
}
async function paintTiles(ctx, region, view, fitCoords, opts = {}) {
  const snap = opts.fitSnap ?? MAP_TILE_SIZE;
  const freeOrigin = opts.fitFreeOrigin ?? false;
  const minSpan = opts.minSpan ?? null;
  const maxZoom = opts.maxZoom ?? MAP_MAX_ZOOM;
  let cur = view;
  let { jobs, tiles } = await fetchTilesForView(cur, region.w, region.h);
  for (
    let step = 0;
    tiles.some((t) => t === null) && step < MAP_TILE_ZOOM_FALLBACK_STEPS && cur.zoom > MAP_MIN_ZOOM;
    step++
  ) {
    cur = computeMapView(fitCoords, region.w, region.h, snap, freeOrigin, cur.zoom - 1, minSpan);
    ({ jobs, tiles } = await fetchTilesForView(cur, region.w, region.h));
  }
  const toPx = regionToPx(region, cur);
  const latLonView = {
    latMin: worldYToLat(cur.top + region.h, cur.zoom),
    latMax: worldYToLat(cur.top, cur.zoom),
    lonMin: worldXToLon(cur.left, cur.zoom),
    lonMax: worldXToLon(cur.left + region.w, cur.zoom),
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(region.ox, region.oy, region.w, region.h);
  ctx.clip();
  const loadedCount = tiles.filter((t) => t !== null).length;
  if (loadedCount === 0) {
    drawFallbackBackground(ctx, region, toPx, latLonView, opts.fallbackJpBox ?? false);
  } else {
    ctx.fillStyle = MAP_SEA_COLOR;
    ctx.fillRect(region.ox, region.oy, region.w, region.h);
    tiles.forEach((img, i) => {
      if (!img) return;
      const j = jobs[i];
      ctx.drawImage(img, region.ox + (j.tx * MAP_TILE_SIZE - cur.left), region.oy + (j.ty * MAP_TILE_SIZE - cur.top));
    });
  }
  ctx.restore();
  return cur;
}
function drawPlaces(ctx, region, view, places) {
  const toPx = regionToPx(region, view);
  ctx.save();
  ctx.beginPath();
  ctx.rect(region.ox, region.oy, region.w, region.h);
  ctx.clip();
  for (const pl of places ?? []) {
    if (!isValidCoord(pl.lat, pl.lon)) continue;
    const { x, y } = toPx(pl.lat, pl.lon);
    if (x < region.ox || x > region.ox + region.w || y < region.oy || y > region.oy + region.h) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#263238";
    ctx.lineWidth = 1.5;
    const s = 6;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    ctx.restore();
    ctx.font = `bold 12px ${MAP_FONT}`;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "rgba(10, 16, 24, 0.85)";
    ctx.lineWidth = 3;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.strokeText(pl.name, x + 7, y - 5);
    ctx.fillText(pl.name, x + 7, y - 5);
  }
  ctx.restore();
}
function placeScalePoints(points, toPx) {
  const placed = [];
  const byScaleDesc = [...points].sort((a, b) => b.scale - a.scale);
  for (const p of byScaleDesc) {
    const base = toPx(p.lat, p.lon);
    const r = mapScaleRadius(p.scale);
    const overlaps = (x2, y2) => placed.some((o) => Math.hypot(x2 - o.x, y2 - o.y) < (r + o.r) * 0.55);
    let { x, y } = base;
    if (overlaps(x, y)) {
      const offsets = [];
      for (const d of [8, 12, 14]) {
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4;
          offsets.push({ dx: Math.round(Math.cos(a) * d), dy: Math.round(Math.sin(a) * d) });
        }
      }
      const found = offsets.find((o) => !overlaps(base.x + o.dx, base.y + o.dy));
      if (found) {
        x = base.x + found.dx;
        y = base.y + found.dy;
      }
    }
    placed.push({ ...p, x, y, r });
  }
  return placed;
}
function drawScaleMarkers(ctx, region, placed) {
  const sorted = [...placed].sort((a, b) => a.scale - b.scale);
  for (const p of sorted) {
    const { x, y, r } = p;
    if (x < region.ox - 20 || x > region.ox + region.w + 20 || y < region.oy - 20 || y > region.oy + region.h + 20)
      continue;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = mapScaleColor(p.scale);
    ctx.fill();
    ctx.strokeStyle = "rgba(10, 16, 24, 0.85)";
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();
    const label = mapScaleLabel(p.scale);
    ctx.font = `bold ${label.length >= 2 ? 11 : 13}px ${MAP_FONT}`;
    ctx.fillStyle = p.scale === 40 ? "#212121" : "#ffffff";
    drawInkCenteredText(ctx, label, x, y);
  }
}
function drawPointLabels(ctx, region, placed, hypoPx, preOccupied = []) {
  const bounds = { x: region.ox, y: region.oy, w: region.w, h: region.h };
  const occupied = [...preOccupied];
  occupied.push(...placed.map((p) => ({ x: p.x - p.r, y: p.y - p.r, w: p.r * 2, h: p.r * 2 })));
  if (hypoPx) occupied.push({ x: hypoPx.x - 15, y: hypoPx.y - 15, w: 30, h: 30 });
  const topPoint = placed.reduce((best, p) => (best === null || p.scale > best.scale ? p : best), null);
  if (topPoint) {
    const size = measureLabel(ctx, topPoint.name);
    const rect = chooseLabelRect({ x: topPoint.x, y: topPoint.y }, size, topPoint.r + 4, occupied, bounds);
    drawLabelRect(ctx, rect, topPoint.name);
    occupied.push(rect);
  }
  if (hypoPx) {
    const size = measureLabel(ctx, "\u9707\u6E90");
    const rect = chooseLabelRect(hypoPx, size, 17, occupied, bounds);
    drawLabelRect(ctx, rect, "\u9707\u6E90", { fg: "#ff8a80" });
  }
}
async function drawMarkerRegion(ctx, region, points, opts = {}) {
  const fitCoords = opts.fitCoords ?? points;
  const view = await paintTiles(ctx, region, region.view, fitCoords, opts);
  const toPx = regionToPx(region, view);
  if (opts.places) drawPlaces(ctx, region, view, opts.places);
  ctx.save();
  ctx.beginPath();
  ctx.rect(region.ox, region.oy, region.w, region.h);
  ctx.clip();
  const placed = placeScalePoints(points, toPx);
  drawScaleMarkers(ctx, region, placed);
  const hypoPx = opts.hypo ? toPx(opts.hypo.lat, opts.hypo.lon) : null;
  if (hypoPx) drawHypoMark(ctx, hypoPx.x, hypoPx.y);
  drawPointLabels(ctx, region, placed, hypoPx, opts.preOccupied ?? []);
  ctx.restore();
  return view;
}
function drawInsetFrame(ctx, rect, label) {
  ctx.strokeStyle = "#10161d";
  ctx.lineWidth = 5;
  ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
  ctx.font = `bold 13px ${MAP_FONT}`;
  const labelRect = { x: rect.x + 6, y: rect.y + 6, w: ctx.measureText(label).width + 16, h: 22 };
  ctx.fillStyle = "rgba(10, 16, 24, 0.85)";
  ctx.beginPath();
  ctx.roundRect(labelRect.x, labelRect.y, labelRect.w, labelRect.h, 4);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, labelRect.x + 8, labelRect.y + labelRect.h / 2 + 1);
  return labelRect;
}
async function drawPointInsets(ctx, mapRect, mainPlaced, mainHypoPx, groups, blockedRects = []) {
  const obstacles = mainPlaced.map((p) => ({ x: p.x, y: p.y, r: p.r, scale: p.scale }));
  if (mainHypoPx) obstacles.push({ x: mainHypoPx.x, y: mainHypoPx.y, r: 15, scale: Number.MAX_SAFE_INTEGER });
  const placedInsets = [...blockedRects];
  for (const group of groups) {
    if (group.points.length === 0 && !group.hypo) continue;
    const items = [...group.points];
    if (group.hypo) items.push(group.hypo);
    const view = computeMapView(items, INSET_W, INSET_H, INSET_SNAP, true);
    const rect = chooseInsetRect(obstacles, group.preference, placedInsets, mapRect);
    placedInsets.push(rect);
    ctx.font = `bold 13px ${MAP_FONT}`;
    const labelRect = { x: rect.x + 6, y: rect.y + 6, w: ctx.measureText(group.label).width + 16, h: 22 };
    await drawMarkerRegion(ctx, { ox: rect.x, oy: rect.y, w: rect.w, h: rect.h, view }, group.points, {
      hypo: group.hypo ?? null,
      preOccupied: [labelRect],
      fitCoords: items,
      fitSnap: INSET_SNAP,
      fitFreeOrigin: true,
    });
    drawInsetFrame(ctx, rect, group.label);
  }
}
const PANEL_BG = "#0b0f14";
const PANEL_ACCENT = "#f57c00";
function drawPanelBase(ctx, title) {
  ctx.fillStyle = PANEL_BG;
  ctx.fillRect(REPORT_PANEL_X, 0, REPORT_PANEL_W, REPORT_H);
  ctx.fillStyle = "#263238";
  ctx.fillRect(REPORT_PANEL_X, 0, 1, REPORT_H);
  ctx.fillStyle = PANEL_ACCENT;
  ctx.fillRect(REPORT_PANEL_X, 0, REPORT_PANEL_W, 40);
  ctx.fillStyle = "#ffffff";
  ctx.font = `bold 19px ${MAP_FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(title, REPORT_PANEL_X + 16, 21, REPORT_PANEL_W - 32);
}
function drawPanelItem(ctx, y, label, value, opts = {}) {
  const x = REPORT_PANEL_X + 18;
  ctx.fillStyle = "#90a4ae";
  ctx.font = `bold 13px ${MAP_FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(label, x, y);
  ctx.fillStyle = opts.color ?? "#ffffff";
  const size = opts.size ?? 30;
  const maxW = REPORT_PANEL_W - 36;
  const measure = (t, s) => {
    ctx.font = `bold ${s}px ${MAP_FONT}`;
    return ctx.measureText(t).width;
  };
  let text = String(value ?? "");
  const drawSize = fitFontSizeToWidth(measure, text, size, maxW);
  if (measure(text, drawSize) > maxW) text = ellipsizeToWidth(measure, text, drawSize, maxW);
  ctx.font = `bold ${drawSize}px ${MAP_FONT}`;
  ctx.fillText(text, x, y + 17);
  if (opts.note) {
    ctx.fillStyle = "#b0bec5";
    ctx.font = `12px ${MAP_FONT}`;
    ctx.fillText(opts.note, x, y + 17 + size + 4, REPORT_PANEL_W - 36);
    return y + 17 + size + 24;
  }
  return y + 17 + size + 10;
}
async function drawOverview(ctx, rect, mainView, hypo) {
  const z = OVERVIEW_ZOOM;
  const wx0 = lonToWorldX(JAPAN_EXTENT.lonMin, z);
  const wx1 = lonToWorldX(JAPAN_EXTENT.lonMax, z);
  const wy0 = latToWorldY(JAPAN_EXTENT.latMax, z);
  const wy1 = latToWorldY(JAPAN_EXTENT.latMin, z);
  const scale = Math.min(rect.w / (wx1 - wx0), rect.h / (wy1 - wy0));
  const drawW = (wx1 - wx0) * scale;
  const drawH = (wy1 - wy0) * scale;
  const dx = rect.x + (rect.w - drawW) / 2;
  const dy = rect.y + (rect.h - drawH) / 2;
  const toOv = (lat, lon) => ({
    x: dx + (lonToWorldX(lon, z) - wx0) * scale,
    y: dy + (latToWorldY(lat, z) - wy0) * scale,
  });
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  ctx.fillStyle = MAP_SEA_COLOR;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  const tx0 = Math.floor(wx0 / MAP_TILE_SIZE);
  const tx1 = Math.floor(wx1 / MAP_TILE_SIZE);
  const ty0 = Math.floor(wy0 / MAP_TILE_SIZE);
  const ty1 = Math.floor(wy1 / MAP_TILE_SIZE);
  const jobs = [];
  for (let tx = tx0; tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) jobs.push({ tx, ty });
  const tiles = await Promise.all(jobs.map((j) => fetchTileImage("gsi", z, j.tx, j.ty)));
  tiles.forEach((img, i) => {
    if (!img) return;
    const j = jobs[i];
    ctx.drawImage(
      img,
      dx + (j.tx * MAP_TILE_SIZE - wx0) * scale,
      dy + (j.ty * MAP_TILE_SIZE - wy0) * scale,
      MAP_TILE_SIZE * scale,
      MAP_TILE_SIZE * scale,
    );
  });
  if (mainView) {
    const a = toOv(worldYToLat(mainView.top, mainView.zoom), worldXToLon(mainView.left, mainView.zoom));
    const b = toOv(
      worldYToLat(mainView.top + 720, mainView.zoom),
      worldXToLon(mainView.left + REPORT_MAP_W, mainView.zoom),
    );
    const rx = Math.max(a.x, rect.x);
    const ry = Math.max(a.y, rect.y);
    const rw = Math.min(b.x, rect.x + rect.w) - rx;
    const rh = Math.min(b.y, rect.y + rect.h) - ry;
    if (rw > 2 && rh > 2) {
      ctx.strokeStyle = "#e53935";
      ctx.lineWidth = 2;
      ctx.strokeRect(rx, ry, rw, rh);
    }
  }
  if (hypo && isValidCoord(hypo.lat, hypo.lon)) {
    const p = toOv(hypo.lat, hypo.lon);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#e53935";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = "#37474f";
  ctx.lineWidth = 1;
  ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
  ctx.fillStyle = "#90a4ae";
  ctx.font = `11px ${MAP_FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("\u51FA\u5178\uFF1A\u56FD\u571F\u5730\u7406\u9662", rect.x, rect.y + rect.h + 5);
}
function drawMapCredit(ctx, text, y = REPORT_H - 8) {
  ctx.font = `12px ${MAP_FONT}`;
  ctx.fillStyle = "rgba(10, 16, 24, 0.72)";
  const w = ctx.measureText(text).width + 16;
  ctx.fillRect(8, y - 17, w, 21);
  ctx.fillStyle = "#eceff1";
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText(text, 16, y);
}
async function buildIntensityMarkerCanvas(points, record, opts = {}) {
  const hypo = isValidCoord(record?.lat, record?.lon) ? { lat: record.lat, lon: record.lon } : null;
  if (!quakeMapRenderable(points ?? [], hypo)) return null;
  const canvas = makeCanvas(1200, 900);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const { main, southwest, ogasawara } = splitRemotePoints(points ?? []);
  const mainCoords = [...main];
  if (hypo) mainCoords.push(hypo);
  const region = { ox: 0, oy: 0, w: 1200, h: 900, view: computeMapView(mainCoords, 1200, 900) };
  const usedView = await drawMarkerRegion(ctx, region, main, {
    hypo,
    places: opts.places,
    fitCoords: mainCoords,
    fallbackJpBox: true,
  });
  const toPx = regionToPx(region, usedView);
  const mainPlaced = placeScalePoints(main, toPx);
  const mainHypoPx = hypo ? toPx(hypo.lat, hypo.lon) : null;
  const groups = [];
  if (southwest.length > 0)
    groups.push({ label: INSET_LABEL_SW, preference: "bottomLeft", points: southwest, hypo: null });
  if (ogasawara.length > 0)
    groups.push({ label: INSET_LABEL_OG, preference: "bottomRight", points: ogasawara, hypo: null });
  await drawPointInsets(ctx, { x: 0, y: 0, w: 1200, h: 900 }, mainPlaced, mainHypoPx, groups);
  const dt = record ? parseJstTime(record.time) : null;
  const timeText = dt ? `${dt.getHours()}\u6642${String(dt.getMinutes()).padStart(2, "0")}\u5206\u3054\u308D` : "";
  const hypoText =
    record?.hypocenter && record.hypocenter !== "\u4E0D\u660E"
      ? `${record.hypocenter}\u306E\u5730\u9707`
      : "\u5730\u9707\u767A\u751F";
  const lines = [
    `\u9707\u5EA6\u901F\u5831 ${timeText} ${hypoText}`.trim(),
    // 📌 観測の無い国外地震には名指せる最大震度が無い。バナーには
    // 「最大震度不明」の代わりにマグニチュードを出す（報告パネルの
    // 主表示と同じ規則）
    useMagnitudeHero(record)
      ? `\u898F\u6A21 M${record.magnitude}`
      : `\u6700\u5927\u9707\u5EA6 ${mapScaleLabel(record?.maxScale ?? 0)}`,
  ];
  ctx.font = `bold 21px ${MAP_FONT}`;
  const textW = Math.max(...lines.map((l) => ctx.measureText(l).width));
  ctx.fillStyle = "rgba(10, 16, 24, 0.78)";
  ctx.fillRect(12, 12, textW + 24, 74);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(lines[0], 24, 20);
  ctx.fillText(lines[1], 24, 52);
  drawMapCredit(
    ctx,
    mapCreditForSource(
      record
        ? quakeMapCredit(record)
        : "\u5730\u56F3: \u56FD\u571F\u5730\u7406\u9662\uFF5CA.A.S \u7DE8\u96C6\u96FB\u6587",
      tileSourceForView(usedView, 1200, 900),
    ),
    892,
  );
  return canvas;
}
function drawLegend(ctx, x, y, counts) {
  const present = MAP_SCALE_ORDER.filter((s) => (counts.get(s) ?? 0) > 0).sort((a, b) => b - a);
  ctx.fillStyle = "#90a4ae";
  ctx.font = `bold 13px ${MAP_FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("\u51E1\u4F8B\uFF08\u5730\u70B9\u6570\uFF09", x, y);
  let ly = y + 22;
  const rows = Math.ceil(present.length / 2);
  present.forEach((s, i) => {
    const col = Math.floor(i / rows);
    const row = i % rows;
    const lx = x + col * 150;
    const ry = ly + row * 26;
    ctx.beginPath();
    ctx.arc(lx + 9, ry + 9, 9, 0, Math.PI * 2);
    ctx.fillStyle = MAP_SCALE_COLORS[s];
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.font = `bold 12px ${MAP_FONT}`;
    ctx.fillStyle = s === 40 ? "#212121" : "#ffffff";
    drawInkCenteredText(ctx, mapScaleLabel(s), lx + 9, ry + 9);
    ctx.font = `13px ${MAP_FONT}`;
    ctx.fillStyle = "#eceff1";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`${mapScaleLabel(s)}\uFF1A${counts.get(s)}`, lx + 24, ry + 9);
  });
}
async function buildIntensityReportCanvas(points, record, opts = {}) {
  const hypo = isValidCoord(record?.lat, record?.lon) ? { lat: record.lat, lon: record.lon } : null;
  if (!quakeMapRenderable(points ?? [], hypo)) return null;
  const canvas = makeCanvas(REPORT_W, REPORT_H);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const { main, southwest, ogasawara } = splitRemotePoints(points ?? []);
  const mainCoords = [...main];
  if (hypo) mainCoords.push(hypo);
  const region = {
    ox: 0,
    oy: 0,
    w: REPORT_MAP_W,
    h: REPORT_H,
    view: computeMapView(mainCoords, REPORT_MAP_W, REPORT_H),
  };
  const usedView = await drawMarkerRegion(ctx, region, main, {
    hypo,
    places: opts.places,
    fitCoords: mainCoords,
    fallbackJpBox: true,
  });
  const toPx = regionToPx(region, usedView);
  const mainPlaced = placeScalePoints(main, toPx);
  const mainHypoPx = hypo ? toPx(hypo.lat, hypo.lon) : null;
  const groups = [];
  if (southwest.length > 0)
    groups.push({ label: INSET_LABEL_SW, preference: "bottomLeft", points: southwest, hypo: null });
  if (ogasawara.length > 0)
    groups.push({ label: INSET_LABEL_OG, preference: "bottomRight", points: ogasawara, hypo: null });
  await drawPointInsets(ctx, { x: 0, y: 0, w: REPORT_MAP_W, h: REPORT_H }, mainPlaced, mainHypoPx, groups);
  drawPanelBase(ctx, "\u9707\u5EA6\u60C5\u5831");
  const dt = record ? parseJstTime(record.time) : null;
  const timeText = dt
    ? `${dt.getMonth() + 1}\u6708${dt.getDate()}\u65E5 ${String(dt.getHours()).padStart(2, "0")}\u6642${String(dt.getMinutes()).padStart(2, "0")}\u5206\u3054\u308D`
    : "\u2015";
  let y = 56;
  const magHero = useMagnitudeHero(record);
  if (magHero) {
    y = drawPanelItem(ctx, y, "\u898F\u6A21", `M${record.magnitude}`, { size: 44 });
  } else {
    y = drawPanelItem(ctx, y, "\u6700\u5927\u9707\u5EA6", mapScaleLabel(record?.maxScale ?? 0), {
      color: mapScaleColor(record?.maxScale ?? 0),
      size: 44,
    });
  }
  y = drawPanelItem(ctx, y, "\u767A\u751F\u6642\u523B", timeText, { size: 22 });
  y = drawPanelItem(ctx, y, "\u9707\u6E90", record?.hypocenter ?? "\u2015", { size: 24 });
  if (!magHero) {
    y = drawPanelItem(
      ctx,
      y,
      "\u898F\u6A21\u30FB\u30DE\u30B0\u30CB\u30C1\u30E5\u30FC\u30C9",
      record?.magnitude !== null && record?.magnitude !== void 0 ? `M${record.magnitude}` : "\u2015",
      { size: 24 },
    );
  }
  y = drawPanelItem(ctx, y, "\u6DF1\u3055", depthLabel(record?.depthKm ?? null), { size: 24 });
  if (magHero) {
    const coords = coordLabel(record?.lat, record?.lon);
    y = drawPanelItem(ctx, y, "\u5730\u57DF", regionLabel(record?.lat, record?.lon), {
      size: 24,
      note: coords || void 0,
    });
  }
  const tsunamiText = tsunamiKindTerm(record?.tsunamiKind, record?.foreign ?? false) ?? "\u2015";
  y = drawPanelItem(ctx, y, "\u6D25\u6CE2", tsunamiText, {
    size: 24,
    color: record?.tsunamiKind === "Advisory" || record?.tsunamiKind === "Warning" ? "#ff8a80" : "#ffffff",
  });
  const counts = /* @__PURE__ */ new Map();
  for (const p of points ?? []) counts.set(p.scale, (counts.get(p.scale) ?? 0) + 1);
  if (counts.size > 0) drawLegend(ctx, REPORT_PANEL_X + 18, y + 4, counts);
  await drawOverview(ctx, PANEL_OVERVIEW_RECT, usedView, hypo);
  drawMapCredit(
    ctx,
    mapCreditForSource(
      record
        ? quakeMapCredit(record)
        : "\u5730\u56F3: \u56FD\u571F\u5730\u7406\u9662\uFF5CA.A.S \u7DE8\u96C6\u96FB\u6587",
      tileSourceForView(usedView, REPORT_MAP_W, REPORT_H),
    ),
  );
  return canvas;
}
function eewFillStyle(ctx, scale, openEnded, x, y) {
  const base = mapScaleColor(scale);
  if (!openEnded) return base;
  const pattern = document.createElement("canvas");
  pattern.width = 14;
  pattern.height = 14;
  const pctx = pattern.getContext("2d");
  if (!pctx) return base;
  pctx.fillStyle = base;
  pctx.fillRect(0, 0, 14, 14);
  pctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
  pctx.lineWidth = 2.5;
  pctx.beginPath();
  pctx.moveTo(-4, 10);
  pctx.lineTo(10, -4);
  pctx.moveTo(4, 18);
  pctx.lineTo(18, 4);
  pctx.stroke();
  const pat = ctx.createPattern(pattern, "repeat");
  if (pat && typeof pat.setTransform === "function") {
    const m = new DOMMatrix();
    m.translateSelf(x, y);
    pat.setTransform(m);
  }
  return pat ?? base;
}
function tracePolygons(ctx, toPx, polygons) {
  for (const poly of polygons) {
    for (const ring of poly) {
      if (!Array.isArray(ring) || ring.length < 2) continue;
      ring.forEach((pt, i) => {
        const p = toPx(pt[1], pt[0]);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
    }
  }
}
function drawEewLabels(ctx, region, fills, hypoPx) {
  const bounds = { x: region.ox, y: region.oy, w: region.w, h: region.h };
  const occupied = fills.map((f) => ({ x: f.x - f.r, y: f.y - f.r, w: f.r * 2, h: f.r * 2 }));
  if (hypoPx) occupied.push({ x: hypoPx.x - 15, y: hypoPx.y - 15, w: 30, h: 30 });
  const sorted = [...fills].sort((a, b) => b.scale - a.scale);
  for (const f of sorted) {
    const text = `${eewCoreName(f.name, f.pref) || f.name} ${mapScaleLabel(f.scale)}`;
    const size = measureLabel(ctx, text);
    const rect = chooseLabelRect({ x: f.x, y: f.y }, size, f.r + 4, occupied, bounds);
    if (occupied.some((o) => rectOverlapArea(rect, o, 1) > size.w * size.h * 0.45)) continue;
    drawLabelRect(ctx, rect, text);
    occupied.push(rect);
  }
  if (hypoPx) {
    const size = measureLabel(ctx, "\u9707\u6E90");
    const rect = chooseLabelRect(hypoPx, size, 17, occupied, bounds);
    drawLabelRect(ctx, rect, "\u9707\u6E90", { fg: "#ff8a80" });
  }
}
async function drawFillRegion(ctx, region, fills, opts = {}) {
  const fitCoords = opts.fitCoords ?? [];
  const view = await paintTiles(ctx, region, region.view, fitCoords, {
    fitSnap: opts.fitSnap,
    fitFreeOrigin: opts.fitFreeOrigin,
    minSpan: opts.minSpan,
    maxZoom: opts.maxZoom,
    fallbackJpBox: opts.fallbackJpBox,
  });
  const toPx = regionToPx(region, view);
  ctx.save();
  ctx.beginPath();
  ctx.rect(region.ox, region.oy, region.w, region.h);
  ctx.clip();
  for (const f of [...fills].sort((a, b) => a.scale - b.scale)) {
    if (!f.polygons || f.polygons.length === 0) continue;
    ctx.beginPath();
    tracePolygons(ctx, toPx, f.polygons);
    ctx.fillStyle = eewFillStyle(ctx, f.scale, f.openEnded, region.ox, region.oy);
    ctx.fill("evenodd");
  }
  for (const f of fills) {
    if (!f.polygons || f.polygons.length === 0) continue;
    ctx.beginPath();
    tracePolygons(ctx, toPx, f.polygons);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.strokeStyle = "rgba(10, 16, 24, 0.55)";
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }
  const hypoPx = opts.hypo ? toPx(opts.hypo.lat, opts.hypo.lon) : null;
  if (hypoPx) drawHypoMark(ctx, hypoPx.x, hypoPx.y);
  const coordFills = fills.filter((f) => isValidCoord(f.lat, f.lon));
  const placed = placeScalePoints(
    coordFills.map((f) => ({ name: f.name, scale: f.scale, lat: f.lat, lon: f.lon, openEnded: f.openEnded })),
    toPx,
  ).map((p) => {
    const src = coordFills.find((f) => f.name === p.name);
    return { ...src, lat: p.lat, lon: p.lon, x: p.x, y: p.y, r: p.r };
  });
  drawScaleMarkers(ctx, region, placed);
  drawEewLabels(ctx, region, placed, hypoPx);
  ctx.restore();
  return view;
}
async function drawEewInsets(ctx, mapRect, mainPlaced, mainHypoPx, groups) {
  const obstacles = mainPlaced.map((p) => ({ x: p.x, y: p.y, r: p.r, scale: p.scale }));
  if (mainHypoPx) obstacles.push({ x: mainHypoPx.x, y: mainHypoPx.y, r: 15, scale: Number.MAX_SAFE_INTEGER });
  const placedInsets = [];
  for (const group of groups) {
    if (group.fills.length === 0) continue;
    const view = computeMapView(group.coords, INSET_W, INSET_H, INSET_SNAP, true, MAP_MAX_ZOOM, {
      lat: 0.45,
      lon: 0.55,
    });
    const rect = chooseInsetRect(obstacles, group.preference, placedInsets, mapRect);
    placedInsets.push(rect);
    await drawFillRegion(ctx, { ox: rect.x, oy: rect.y, w: rect.w, h: rect.h, view }, group.fills, {
      fitCoords: group.coords,
      fitSnap: INSET_SNAP,
      fitFreeOrigin: true,
      maxZoom: MAP_MAX_ZOOM,
      minSpan: { lat: 0.45, lon: 0.55 },
    });
    drawInsetFrame(ctx, rect, group.label);
  }
}
const EEW_MIN_SPAN = { lat: 0.45, lon: 0.55 };
const EEW_MAX_ZOOM = 11;
function drawEewPanel(ctx, eew, headline) {
  drawPanelBase(ctx, "\u7DCA\u6025\u5730\u9707\u901F\u5831");
  let y = 56;
  y = drawPanelItem(ctx, y, "\u898B\u51FA\u3057", headline || "\u2015", { size: 22 });
  y = drawPanelItem(ctx, y, "\u6700\u5927\u9707\u5EA6", mapScaleLabel(eew.estScale ?? 0), {
    color: mapScaleColor(eew.estScale ?? 0),
    size: 44,
  });
  const dt = parseJstTime(eew.originTime);
  const timeText = dt
    ? `${dt.getMonth() + 1}\u6708${dt.getDate()}\u65E5 ${String(dt.getHours()).padStart(2, "0")}\u6642${String(dt.getMinutes()).padStart(2, "0")}\u5206\u3054\u308D`
    : "\u2015";
  y = drawPanelItem(ctx, y, "\u767A\u751F\u6642\u523B", timeText, { size: 22 });
  y = drawPanelItem(ctx, y, "\u9707\u6E90", eew.hypocenter ?? "\u2015", { size: 24 });
  y = drawPanelItem(
    ctx,
    y,
    "\u898F\u6A21\u30FB\u30DE\u30B0\u30CB\u30C1\u30E5\u30FC\u30C9",
    eew.estMagnitude !== null && eew.estMagnitude !== void 0 ? `M${eew.estMagnitude}` : "\u2015",
    { size: 24 },
  );
  y = drawPanelItem(ctx, y, "\u6DF1\u3055", depthLabel(eew.estDepthKm ?? null), { size: 24 });
  const areaCount = eew.areas?.length ?? 0;
  const topAreas = [...(eew.areas ?? [])]
    .sort((a, b) => b.scale - a.scale)
    .slice(0, 3)
    .map((a) => a.name)
    .join("\u3001");
  y = drawPanelItem(ctx, y, "\u5BFE\u8C61\u5730\u57DF", `${areaCount}\u5730\u57DF`, {
    size: 24,
    note: topAreas ? `\u5F37\u3044\u5730\u57DF: ${topAreas}` : void 0,
  });
  const legendY = panelLegendTop(y);
  ctx.fillStyle = "#90a4ae";
  ctx.font = `bold 13px ${MAP_FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("\u51E1\u4F8B", REPORT_PANEL_X + 18, legendY);
  ctx.fillStyle = MAP_SCALE_COLORS[45];
  ctx.fillRect(REPORT_PANEL_X + 18, legendY + 22, 18, 12);
  ctx.fillStyle = "#eceff1";
  ctx.font = `12px ${MAP_FONT}`;
  ctx.fillText(
    "\u9762\u3067\u5857\u308A\u3064\u3076\u3057\uFF08\u4E88\u6E2C\u9707\u5EA6\uFF09",
    REPORT_PANEL_X + 44,
    legendY + 21,
  );
  ctx.fillStyle = MAP_SCALE_COLORS[45];
  ctx.fillRect(REPORT_PANEL_X + 18, legendY + 42, 18, 12);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(REPORT_PANEL_X + 18, legendY + 54);
  ctx.lineTo(REPORT_PANEL_X + 36, legendY + 42);
  ctx.stroke();
  ctx.fillStyle = "#eceff1";
  ctx.fillText(
    "\u659C\u7DDA\u306F\u300C\u4EE5\u4E0A\u300D\uFF085\u5F31\u4EE5\u4E0A\u306A\u3069\uFF09",
    REPORT_PANEL_X + 44,
    legendY + 41,
  );
}
async function buildEewFillCanvas(eew, headline) {
  const { loadAndResolveEewFills } = await import("./map-data");
  const { fills, unresolved } = await loadAndResolveEewFills(eew);
  if (fills.length === 0) return null;
  const canvas = makeCanvas(REPORT_W, REPORT_H);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const hypo = isValidCoord(eew.lat, eew.lon) ? { lat: eew.lat, lon: eew.lon } : null;
  const { main, southwest, ogasawara } = splitRemotePoints(fills.filter((f) => isValidCoord(f.lat, f.lon)));
  const mainCoords = main.map((f) => ({ lat: f.lat, lon: f.lon }));
  if (hypo) mainCoords.push(hypo);
  const region = {
    ox: 0,
    oy: 0,
    w: REPORT_MAP_W,
    h: REPORT_H,
    view: computeMapView(mainCoords, REPORT_MAP_W, REPORT_H, MAP_TILE_SIZE, false, EEW_MAX_ZOOM, EEW_MIN_SPAN),
  };
  const usedView = await drawFillRegion(ctx, region, main, {
    hypo,
    fitCoords: mainCoords,
    maxZoom: EEW_MAX_ZOOM,
    minSpan: EEW_MIN_SPAN,
    fallbackJpBox: true,
  });
  const toPx = regionToPx(region, usedView);
  const mainPlaced = main
    .filter((f) => isValidCoord(f.lat, f.lon))
    .map((f) => {
      const p = toPx(f.lat, f.lon);
      return { ...f, x: p.x, y: p.y, r: mapScaleRadius(f.scale) };
    });
  const mainHypoPx = hypo ? toPx(hypo.lat, hypo.lon) : null;
  const groups = [];
  if (southwest.length > 0)
    groups.push({
      label: INSET_LABEL_SW,
      preference: "bottomLeft",
      fills: southwest,
      coords: southwest.map((f) => ({ lat: f.lat, lon: f.lon })),
    });
  if (ogasawara.length > 0)
    groups.push({
      label: INSET_LABEL_OG,
      preference: "bottomRight",
      fills: ogasawara,
      coords: ogasawara.map((f) => ({ lat: f.lat, lon: f.lon })),
    });
  await drawEewInsets(ctx, { x: 0, y: 0, w: REPORT_MAP_W, h: REPORT_H }, mainPlaced, mainHypoPx, groups);
  drawEewPanel(ctx, eew, headline);
  await drawOverview(ctx, PANEL_OVERVIEW_RECT, usedView, hypo);
  drawMapCredit(
    ctx,
    mapCreditForSource(
      "\u5730\u56F3: \u56FD\u571F\u5730\u7406\u9662 / \u533A\u57DF: NII \u6C17\u8C61\u5E81\u9632\u707D\u60C5\u5831XML\u30D5\u30A9\u30FC\u30DE\u30C3\u30C8\u30FB\u30C7\u30FC\u30BF\u30BB\u30C3\u30C8\uFF5CA.A.S \u7DE8\u96C6\u96FB\u6587",
      tileSourceForView(usedView, REPORT_MAP_W, REPORT_H),
    ),
  );
  return { canvas, resolved: fills.length, unresolved };
}
async function buildEewReportCanvas(eew, headline) {
  const { loadAndResolveEewFills } = await import("./map-data");
  const { fills } = await loadAndResolveEewFills(eew);
  const coordFills = fills.filter((f) => isValidCoord(f.lat, f.lon));
  if (coordFills.length === 0) return null;
  const canvas = makeCanvas(REPORT_W, REPORT_H);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const hypo = isValidCoord(eew.lat, eew.lon) ? { lat: eew.lat, lon: eew.lon } : null;
  const { main, southwest, ogasawara } = splitRemotePoints(
    coordFills.map((f) => ({ name: f.name, scale: f.scale, lat: f.lat, lon: f.lon, openEnded: f.openEnded })),
  );
  const mainCoords = [...main];
  if (hypo) mainCoords.push(hypo);
  const region = {
    ox: 0,
    oy: 0,
    w: REPORT_MAP_W,
    h: REPORT_H,
    view: computeMapView(mainCoords, REPORT_MAP_W, REPORT_H),
  };
  const usedView = await drawMarkerRegion(ctx, region, main, { hypo, fitCoords: mainCoords, fallbackJpBox: true });
  const toPx = regionToPx(region, usedView);
  const mainPlaced = placeScalePoints(main, toPx);
  const mainHypoPx = hypo ? toPx(hypo.lat, hypo.lon) : null;
  const groups = [];
  if (southwest.length > 0)
    groups.push({ label: INSET_LABEL_SW, preference: "bottomLeft", points: southwest, hypo: null });
  if (ogasawara.length > 0)
    groups.push({ label: INSET_LABEL_OG, preference: "bottomRight", points: ogasawara, hypo: null });
  await drawPointInsets(ctx, { x: 0, y: 0, w: REPORT_MAP_W, h: REPORT_H }, mainPlaced, mainHypoPx, groups);
  drawEewPanel(ctx, eew, headline);
  await drawOverview(ctx, PANEL_OVERVIEW_RECT, usedView, hypo);
  drawMapCredit(
    ctx,
    mapCreditForSource(
      "\u5730\u56F3: \u56FD\u571F\u5730\u7406\u9662\uFF5CA.A.S \u7DE8\u96C6\u96FB\u6587",
      tileSourceForView(usedView, REPORT_MAP_W, REPORT_H),
    ),
  );
  return canvas;
}
const TSUNAMI_GRADE_COLORS = {
  MajorWarning: "#c2185b",
  Warning: "#e53935",
  Watch: "#fdd835",
  Forecast: "#78909c",
};
const TSUNAMI_GRADE_RANK = GRADE_RANK;
function drawTsunamiPanel(ctx, tsunami) {
  drawPanelBase(ctx, "\u6D25\u6CE2\u60C5\u5831");
  let y = 56;
  const dt = parseJstTime(tsunami.time);
  const timeText = dt
    ? `${dt.getMonth() + 1}\u6708${dt.getDate()}\u65E5 ${String(dt.getHours()).padStart(2, "0")}\u6642${String(dt.getMinutes()).padStart(2, "0")}\u5206`
    : "\u2015";
  y = drawPanelItem(ctx, y, "\u767A\u8868\u6642\u523B", timeText, { size: 22 });
  const displayGrade = tsunamiDisplayGrade(tsunami.grade, tsunami.areas ?? []);
  y = drawPanelItem(
    ctx,
    y,
    "\u767A\u8868\u7A2E\u5225",
    tsunamiGradeLabel(tsunami.grade, tsunami.areas ?? []) ?? "\u6D25\u6CE2\u60C5\u5831",
    {
      size: 30,
      color: (displayGrade && TSUNAMI_GRADE_COLORS[displayGrade]) ?? "#ffffff",
    },
  );
  const top = strongestTsunamiArea(tsunami.areas ?? []);
  y = drawPanelItem(
    ctx,
    y,
    "\u5BFE\u8C61\u533A\u57DF",
    `${tsunami.areas?.filter((a) => !a.cancelled).length ?? 0}\u533A\u57DF`,
    {
      size: 24,
      note: top ? `\u6700\u3082\u5F37\u3044\u533A\u57DF: ${top.name}` : void 0,
    },
  );
  const legendY = panelLegendTop(y);
  ctx.fillStyle = "#90a4ae";
  ctx.font = `bold 13px ${MAP_FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("\u51E1\u4F8B", REPORT_PANEL_X + 18, legendY);
  const legend = [
    ["MajorWarning", "\u5927\u6D25\u6CE2\u8B66\u5831"],
    ["Warning", "\u6D25\u6CE2\u8B66\u5831"],
    ["Watch", "\u6D25\u6CE2\u6CE8\u610F\u5831"],
    ["Forecast", "\u6D25\u6CE2\u4E88\u5831"],
  ];
  legend.forEach(([g, label], i) => {
    const ly = legendY + 24 + i * 22;
    ctx.fillStyle = TSUNAMI_GRADE_COLORS[g];
    ctx.fillRect(REPORT_PANEL_X + 18, ly, 22, 6);
    ctx.fillStyle = "#eceff1";
    ctx.font = `12px ${MAP_FONT}`;
    ctx.fillText(label, REPORT_PANEL_X + 48, ly - 3);
  });
}
async function buildTsunamiCoastCanvas(tsunami) {
  const { loadAndResolveTsunamiCoast } = await import("./map-data");
  const { areas } = await loadAndResolveTsunamiCoast(tsunami);
  if (areas.length === 0) return null;
  const canvas = makeCanvas(REPORT_W, REPORT_H);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const fitCoords = areas.map((a) => ({ lat: a.lat, lon: a.lon }));
  for (const a of areas) for (const line of a.lines) for (const [lon, lat] of line) fitCoords.push({ lat, lon });
  const region = {
    ox: 0,
    oy: 0,
    w: REPORT_MAP_W,
    h: REPORT_H,
    view: computeMapView(fitCoords, REPORT_MAP_W, REPORT_H),
  };
  const usedView = await paintTiles(ctx, region, region.view, fitCoords, { fallbackJpBox: true });
  const toPx = regionToPx(region, usedView);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, REPORT_MAP_W, REPORT_H);
  ctx.clip();
  for (const pass of [0, 1]) {
    for (const a of areas) {
      ctx.beginPath();
      for (const line of a.lines) {
        line.forEach(([lon, lat], i) => {
          const p = toPx(lat, lon);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
      }
      if (pass === 0) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
        ctx.lineWidth = 8;
      } else {
        ctx.strokeStyle = TSUNAMI_GRADE_COLORS[a.grade] ?? "#1e88e5";
        ctx.lineWidth = 5;
      }
      ctx.lineJoin = "round";
      ctx.stroke();
    }
  }
  ctx.restore();
  drawTsunamiPanel(ctx, tsunami);
  await drawOverview(ctx, PANEL_OVERVIEW_RECT, usedView, null);
  drawMapCredit(
    ctx,
    mapCreditForSource(
      "\u5730\u56F3: \u56FD\u571F\u5730\u7406\u9662 / \u6D77\u5CB8\u7DDA: Natural Earth\uFF5CA.A.S \u7DE8\u96C6\u96FB\u6587",
      tileSourceForView(usedView, REPORT_MAP_W, REPORT_H),
    ),
  );
  return canvas;
}
async function buildTsunamiReportCanvas(tsunami) {
  const { loadAndResolveTsunamiPoints } = await import("./map-data");
  const { areas } = await loadAndResolveTsunamiPoints(tsunami);
  if (areas.length === 0) return null;
  const canvas = makeCanvas(REPORT_W, REPORT_H);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const markers = areas.map((a) => ({ ...a, rank: TSUNAMI_GRADE_RANK[a.grade] ?? 0 }));
  const { main, southwest, ogasawara } = splitRemotePoints(markers);
  const region = { ox: 0, oy: 0, w: REPORT_MAP_W, h: REPORT_H, view: computeMapView(main, REPORT_MAP_W, REPORT_H) };
  const usedView = await paintTiles(ctx, region, region.view, main, { fallbackJpBox: true });
  const toPx = regionToPx(region, usedView);
  const drawZone = (a) => {
    const p = toPx(a.lat, a.lon);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
    ctx.fillStyle = TSUNAMI_GRADE_COLORS[a.grade] ?? "#1e88e5";
    ctx.fill();
    ctx.strokeStyle = "rgba(10, 16, 24, 0.85)";
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = `bold 11px ${MAP_FONT}`;
    ctx.fillStyle = a.grade === "Watch" ? "#212121" : "#ffffff";
    drawInkCenteredText(ctx, "\u6D25", p.x, p.y);
    return { ...a, x: p.x, y: p.y, r: 13 };
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, REPORT_MAP_W, REPORT_H);
  ctx.clip();
  const mainPlaced = [...main].sort((a, b) => a.rank - b.rank).map(drawZone);
  ctx.restore();
  const insetGroups = [];
  const toInsetPoints = (list) =>
    list.map((a) => ({ name: a.name, scale: a.rank === 3 ? 70 : a.rank === 2 ? 50 : 20, lat: a.lat, lon: a.lon }));
  if (southwest.length > 0)
    insetGroups.push({ label: INSET_LABEL_SW, preference: "bottomLeft", points: toInsetPoints(southwest), hypo: null });
  if (ogasawara.length > 0)
    insetGroups.push({
      label: INSET_LABEL_OG,
      preference: "bottomRight",
      points: toInsetPoints(ogasawara),
      hypo: null,
    });
  await drawPointInsets(
    ctx,
    { x: 0, y: 0, w: REPORT_MAP_W, h: REPORT_H },
    mainPlaced.map((p) => ({ name: p.name, scale: p.rank, lat: p.lat, lon: p.lon, x: p.x, y: p.y, r: p.r })),
    null,
    insetGroups,
  );
  drawTsunamiPanel(ctx, tsunami);
  await drawOverview(ctx, PANEL_OVERVIEW_RECT, usedView, null);
  drawMapCredit(
    ctx,
    mapCreditForSource(
      "\u5730\u56F3: \u56FD\u571F\u5730\u7406\u9662\uFF5CA.A.S \u7DE8\u96C6\u96FB\u6587",
      tileSourceForView(usedView, REPORT_MAP_W, REPORT_H),
    ),
  );
  return canvas;
}
export {
  TSUNAMI_GRADE_COLORS,
  TSUNAMI_GRADE_RANK,
  buildEewFillCanvas,
  buildEewReportCanvas,
  buildIntensityMarkerCanvas,
  buildIntensityReportCanvas,
  buildTsunamiCoastCanvas,
  buildTsunamiReportCanvas,
};
