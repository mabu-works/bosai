/* Tests: per-kind detail pages (DESIGN #27) — the page list
   covers exactly the kinds the site subscribes to (A2S_EVENT_KINDS)
   and labels (KIND_LABELS), slugs are unique, the two kinds with
   pre-existing dedicated routes are excluded from the dynamic
   params, and prev/next neighbours follow the page order. */

import { describe, expect, it } from "vitest";
import { A2S_EVENT_KINDS } from "@/lib/a2s";
import { KIND_LABELS } from "@/lib/kind-labels";
import {
  KIND_DYNAMIC_SLUGS,
  KIND_PAGES,
  KIND_PAGE_ORDER,
  kindNeighbours,
  kindPageBySlug,
  kindPageHref,
  kindPagesCoverAllKinds,
} from "@/lib/kind-pages";

describe("kind pages (DESIGN #27)", () => {
  it("covers exactly the 27 subscribed kinds, in dashboard order", () => {
    expect(kindPagesCoverAllKinds()).toBe(true);
    expect(KIND_PAGES).toHaveLength(27);
    expect(new Set(KIND_PAGE_ORDER)).toEqual(new Set(A2S_EVENT_KINDS));
  });

  it("labels come from KIND_LABELS, never invented", () => {
    for (const p of KIND_PAGES) expect(p.label).toBe(KIND_LABELS[p.slug]);
  });

  it("slugs are unique and are the kind ids themselves", () => {
    expect(new Set(KIND_PAGE_ORDER).size).toBe(KIND_PAGE_ORDER.length);
    for (const slug of KIND_PAGE_ORDER) expect(A2S_EVENT_KINDS).toContain(slug);
  });

  it("quake and forecast keep their dedicated routes and leave the dynamic params", () => {
    expect(kindPageBySlug("quake")?.dedicatedHref).toBe("/quakes");
    expect(kindPageBySlug("forecast")?.dedicatedHref).toBe("/forecast");
    expect(KIND_DYNAMIC_SLUGS).toHaveLength(25);
    expect(KIND_DYNAMIC_SLUGS).not.toContain("quake");
    expect(KIND_DYNAMIC_SLUGS).not.toContain("forecast");
  });

  it("hrefs resolve to the dedicated route or /<slug>/", () => {
    expect(kindPageHref(kindPageBySlug("eew")!)).toBe("/eew");
    expect(kindPageHref(kindPageBySlug("quake")!)).toBe("/quakes");
    expect(kindPageHref(kindPageBySlug("forecast")!)).toBe("/forecast");
  });

  it("neighbours follow the page order, with null at the ends", () => {
    const first = kindNeighbours(KIND_PAGE_ORDER[0]);
    expect(first.prev).toBeNull();
    expect(first.next?.slug).toBe(KIND_PAGE_ORDER[1]);
    const last = kindNeighbours(KIND_PAGE_ORDER[KIND_PAGE_ORDER.length - 1]);
    expect(last.next).toBeNull();
    expect(last.prev?.slug).toBe(KIND_PAGE_ORDER[KIND_PAGE_ORDER.length - 2]);
    expect(kindNeighbours("no-such-kind")).toEqual({ prev: null, next: null });
  });
});
