// ==========================================
// 🗂️ 種別ページの並び順
// 種別詳細ページの表示順と、前後ナビ・対応表を作る。
// ==========================================

import { A2S_EVENT_KINDS } from "./a2s.js";
import { KIND_LABELS } from "./kind-labels.js";
const KIND_PAGE_ORDER = [
  "eew",
  "tsunami",
  "evacuation",
  "quake",
  "warning",
  "typhoon",
  "power-outage",
  "telecom-outage",
  "quake-advisory",
  "flood",
  "sediment",
  "tornado",
  "record-rain",
  "linear-rain",
  "weather-info",
  "forecast",
  "outlook",
  "marine-warning",
  "marine-forecast",
  "lightning",
  "volcano",
  "heat",
  "river",
  "dam",
  "road-closure",
  "tide",
  "fdma-report",
];
const DEDICATED_HREFS = {
  quake: "/quakes",
  forecast: "/forecast",
};
const KIND_PAGES = KIND_PAGE_ORDER.map((slug) => ({
  slug,
  label: KIND_LABELS[slug] ?? slug,
  ...(DEDICATED_HREFS[slug] ? { dedicatedHref: DEDICATED_HREFS[slug] } : {}),
}));
function kindPageHref(page) {
  return page.dedicatedHref ?? `/${page.slug}`;
}
const KIND_DYNAMIC_SLUGS = KIND_PAGES.filter((p) => !p.dedicatedHref).map((p) => p.slug);
function kindPageBySlug(slug) {
  return KIND_PAGES.find((p) => p.slug === slug) ?? null;
}
function kindNeighbours(slug) {
  const i = KIND_PAGE_ORDER.indexOf(slug);
  if (i < 0) return { prev: null, next: null };
  return {
    prev: i > 0 ? KIND_PAGES[i - 1] : null,
    next: i < KIND_PAGE_ORDER.length - 1 ? KIND_PAGES[i + 1] : null,
  };
}
function kindPagesCoverAllKinds() {
  const slugs = new Set(KIND_PAGE_ORDER);
  return (
    slugs.size === KIND_PAGE_ORDER.length &&
    A2S_EVENT_KINDS.every((k) => slugs.has(k)) &&
    KIND_PAGE_ORDER.every((s) => A2S_EVENT_KINDS.includes(s)) &&
    KIND_PAGE_ORDER.every((s) => typeof KIND_LABELS[s] === "string")
  );
}
export {
  KIND_DYNAMIC_SLUGS,
  KIND_PAGES,
  KIND_PAGE_ORDER,
  kindNeighbours,
  kindPageBySlug,
  kindPageHref,
  kindPagesCoverAllKinds,
};
