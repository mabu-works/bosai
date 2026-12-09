// ==========================================
// 🔢 地震詳細の要約要素データ
// 地震詳細ページのダッシュボード風要素（大きな数字の指標カードと
// 震度別の区域数ストリップ）の土台になる純関数群。ArcGIS
// Dashboards の地震ダッシュボードの図式を参考にしたが、使うのは
// bosai が既に保持するイベントデータだけで、新しい取得はしない。
// データが無い要素は呼び出し側で出さない（値は捏造しない）。
// ==========================================

import { scaleLabel } from "./core.js";
import { MAP_SCALE_ORDER } from "./map-geo.js";

// 📊 震度別の区域数: 地域の点（isArea）だけを区域名で一意化し
// （同じ区域が複数あれば最大の震度で数える）、震度1から観測最大の
// 段までを連続させて各段の区域数を返す。地域の点が1件も無い
// イベント（国外地震など）では null を返し、呼び出し側は
// ストリップ自体を表示しない
function intensityBandCounts(points) {
  if (!Array.isArray(points)) return null;
  const byArea = new Map();
  for (const p of points) {
    if (!p || !p.isArea || !(p.scale > 0)) continue;
    const name = p.addr || p.pref;
    if (!name) continue;
    const prev = byArea.get(name);
    if (prev === undefined || p.scale > prev) byArea.set(name, p.scale);
  }
  if (byArea.size === 0) return null;
  const maxScale = Math.max(...byArea.values());
  const bands = [];
  for (const scale of MAP_SCALE_ORDER) {
    if (scale > maxScale) break;
    let count = 0;
    for (const s of byArea.values()) if (s === scale) count++;
    bands.push({ scale, label: scaleLabel(scale), count });
  }
  return bands;
}

export { intensityBandCounts };
