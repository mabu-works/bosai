/* bosai — per-kind detail pages (DESIGN #27, v1.2.0 ページ分割).
   The dashboard presents all 27 A.A.S kinds (A2S_EVENT_KINDS);
   each kind also gets its own page. The slug is the kind id
   itself — the stable identifier the hub, the store and
   KIND_LABELS already use — never a new name.
   Order is the dashboard's display order (banners first, then
   the dedicated sections, then the advisory sections in render
   order), which is also the prev/next order on detail pages.
   Two kinds already own a dedicated top-level route and keep it:
   quake （地震一覧 /quakes, with /quake?id=… per event) and
   forecast （予報くらべ /forecast). A static segment wins over
   the [kind] dynamic segment in the App Router, so those two
   are excluded from the dynamic params and their index/prev/
   next links point at the dedicated route instead. */

import { A2S_EVENT_KINDS } from "./a2s";
import { KIND_LABELS } from "./kind-labels";

export interface KindPage {
  slug: string;
  label: string;
  /** Dedicated route that stands in for /<slug>/, when one exists. */
  dedicatedHref?: string;
}

// 🗂️ Dashboard display order (27 kinds).
export const KIND_PAGE_ORDER: readonly string[] = [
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

const DEDICATED_HREFS: Record<string, string> = {
  quake: "/quakes",
  forecast: "/forecast",
};

export const KIND_PAGES: KindPage[] = KIND_PAGE_ORDER.map((slug) => ({
  slug,
  label: KIND_LABELS[slug] ?? slug,
  ...(DEDICATED_HREFS[slug] ? { dedicatedHref: DEDICATED_HREFS[slug] } : {}),
}));

/** 🔗 Where a kind's detail link points (dedicated route or /<slug>/). */
export function kindPageHref(page: KindPage): string {
  return page.dedicatedHref ?? `/${page.slug}`;
}

/** 🗂️ Slugs the [kind] dynamic route serves (dedicated-route kinds excluded). */
export const KIND_DYNAMIC_SLUGS: string[] = KIND_PAGES.filter((p) => !p.dedicatedHref).map((p) => p.slug);

export function kindPageBySlug(slug: string): KindPage | null {
  return KIND_PAGES.find((p) => p.slug === slug) ?? null;
}

/** ⬅️➡️ Neighbours in dashboard display order (null at the ends). */
export function kindNeighbours(slug: string): { prev: KindPage | null; next: KindPage | null } {
  const i = KIND_PAGE_ORDER.indexOf(slug);
  if (i < 0) return { prev: null, next: null };
  return {
    prev: i > 0 ? KIND_PAGES[i - 1] : null,
    next: i < KIND_PAGE_ORDER.length - 1 ? KIND_PAGES[i + 1] : null,
  };
}

// 🚧 Consistency guard for tests: the page list must cover
// exactly the kinds the site subscribes to and labels.
export function kindPagesCoverAllKinds(): boolean {
  const slugs = new Set(KIND_PAGE_ORDER);
  return (
    slugs.size === KIND_PAGE_ORDER.length &&
    A2S_EVENT_KINDS.every((k) => slugs.has(k)) &&
    KIND_PAGE_ORDER.every((s) => (A2S_EVENT_KINDS as readonly string[]).includes(s)) &&
    KIND_PAGE_ORDER.every((s) => typeof KIND_LABELS[s] === "string")
  );
}
