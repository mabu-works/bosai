/* Tests: lib/map-geo.ts — Mercator maths, view fitting, remote split,
   label/inset placement. */

import { describe, expect, it } from "vitest";
import {
  chooseInsetRect,
  chooseLabelRect,
  computeMapView,
  EEW_PANEL_LEGEND_H,
  ellipsizeToWidth,
  fitFontSizeToWidth,
  isValidCoord,
  latToWorldY,
  lonToWorldX,
  mapCreditForSource,
  mapScaleColor,
  mapScaleLabel,
  PANEL_LEGEND_GAP,
  PANEL_OVERVIEW_RECT,
  panelLegendTop,
  quakeMapRenderable,
  rectOverlapArea,
  remoteRegionOf,
  splitRemotePoints,
  tileJobsForView,
  tileSourceForView,
  tileUrlFor,
  TSUNAMI_PANEL_LEGEND_H,
  useMagnitudeHero,
  worldXToLon,
  worldYToLat,
  type Rect,
} from "@/lib/map-geo";

describe("Mercator conversions", () => {
  it("round-trips lon/lat", () => {
    for (const z of [4, 7, 9]) {
      expect(worldXToLon(lonToWorldX(139.7671, z), z)).toBeCloseTo(139.7671, 6);
      expect(worldYToLat(latToWorldY(35.6812, z), z)).toBeCloseTo(35.6812, 6);
    }
  });
  it("clamps latitude to the Mercator limit", () => {
    expect(latToWorldY(89, 5)).toBe(latToWorldY(85.0511, 5));
  });
});

describe("isValidCoord", () => {
  it("accepts in-range numbers only", () => {
    expect(isValidCoord(35, 139)).toBe(true);
    expect(isValidCoord(91, 139)).toBe(false);
    expect(isValidCoord(35, 181)).toBe(false);
    expect(isValidCoord("35", 139)).toBe(false);
    expect(isValidCoord(null, 139)).toBe(false);
    expect(isValidCoord(NaN, 139)).toBe(false);
  });
});

describe("map scale helpers", () => {
  it("uses the bot-format labels (5- / 5+ style)", () => {
    expect(mapScaleLabel(45)).toBe("5-");
    expect(mapScaleLabel(50)).toBe("5+");
    expect(mapScaleLabel(70)).toBe("7");
    expect(mapScaleLabel(-1)).toBe("不明");
  });
  it("colours intermediate values with the class below", () => {
    expect(mapScaleColor(45)).toBe("#fb8c00");
    expect(mapScaleColor(47)).toBe("#fb8c00");
    expect(mapScaleColor(70)).toBe("#6a1b9a");
  });
});

describe("computeMapView", () => {
  const pts = [
    { lat: 35.0, lon: 139.0 },
    { lat: 36.0, lon: 140.0 },
    { lat: 35.5, lon: 139.5 },
  ];
  it("fits every point inside the viewport with margin", () => {
    const view = computeMapView(pts, 960, 720);
    for (const p of pts) {
      const x = lonToWorldX(p.lon, view.zoom) - view.left;
      const y = latToWorldY(p.lat, view.zoom) - view.top;
      expect(x).toBeGreaterThanOrEqual(22);
      expect(x).toBeLessThanOrEqual(960 - 22);
      expect(y).toBeGreaterThanOrEqual(22);
      expect(y).toBeLessThanOrEqual(720 - 22);
    }
    expect(view.zoom).toBeGreaterThanOrEqual(5);
    expect(view.zoom).toBeLessThanOrEqual(9);
  });
  it("snaps the origin to the tile grid by default", () => {
    const view = computeMapView(pts, 960, 720);
    expect(view.left % 256).toBe(0);
    expect(view.top % 256).toBe(0);
  });
  it("honours a caller maxZoom and min span (EEW fill settings)", () => {
    const view = computeMapView([{ lat: 35.6, lon: 139.7 }], 960, 720, 256, false, 11, { lat: 0.45, lon: 0.55 });
    expect(view.zoom).toBeLessThanOrEqual(11);
    const x = lonToWorldX(139.7, view.zoom) - view.left;
    expect(x).toBeGreaterThanOrEqual(22);
  });
  it("tile jobs cover the region", () => {
    const view = computeMapView(pts, 960, 720);
    const jobs = tileJobsForView(view, 960, 720);
    expect(jobs.length).toBeGreaterThan(0);
    const maxDx = Math.max(...jobs.map((j) => j.tx)) - Math.min(...jobs.map((j) => j.tx));
    expect((maxDx + 1) * 256).toBeGreaterThanOrEqual(960);
  });
});

describe("remote region split", () => {
  it("classifies by the bot thresholds", () => {
    expect(remoteRegionOf(31.4, 131.9)).toBe("southwest");
    expect(remoteRegionOf(31.4, 132.0)).toBeNull();
    expect(remoteRegionOf(33.4, 139.5)).toBe("ogasawara");
    expect(remoteRegionOf(35.6, 139.7)).toBeNull();
  });
  it("splits only when a mainland point exists", () => {
    const items = [
      { lat: 35.6, lon: 139.7, id: "main" },
      { lat: 26.2, lon: 127.7, id: "sw" },
      { lat: 27.1, lon: 142.2, id: "og" },
    ];
    const split = splitRemotePoints(items);
    expect(split.main.map((i) => i.id)).toEqual(["main"]);
    expect(split.southwest.map((i) => i.id)).toEqual(["sw"]);
    expect(split.ogasawara.map((i) => i.id)).toEqual(["og"]);
    const remoteOnly = splitRemotePoints(items.slice(1));
    expect(remoteOnly.main).toHaveLength(2);
    expect(remoteOnly.southwest).toHaveLength(0);
  });
});

describe("label and inset placement", () => {
  it("rectOverlapArea measures intersections", () => {
    expect(rectOverlapArea({ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 20, w: 5, h: 5 })).toBe(0);
    expect(rectOverlapArea({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 })).toBe(25);
  });
  it("chooseLabelRect avoids occupied space and stays in bounds", () => {
    const bounds = { x: 0, y: 0, w: 400, h: 300 };
    const above = { x: 180, y: 76, w: 40, h: 20 };
    const rect = chooseLabelRect({ x: 200, y: 100 }, { w: 40, h: 20 }, 4, [above], bounds);
    expect(rectOverlapArea(rect, above, 2)).toBe(0);
    expect(rect.x).toBeGreaterThanOrEqual(bounds.x);
    expect(rect.x + rect.w).toBeLessThanOrEqual(bounds.x + bounds.w);
  });
  it("chooseInsetRect prefers the requested corner when free", () => {
    const mapRect = { x: 0, y: 0, w: 960, h: 720 };
    const rect = chooseInsetRect([], "bottomLeft", [], mapRect);
    expect(rect.x).toBe(12);
    expect(rect.y).toBe(720 - 12 - 250);
    const rectR = chooseInsetRect([], "bottomRight", [], mapRect);
    expect(rectR.x).toBe(960 - 12 - 330);
  });
  it("chooseInsetRect avoids blocked corners", () => {
    const mapRect = { x: 0, y: 0, w: 960, h: 720 };
    const blocked = [{ x: 12, y: 720 - 12 - 250, w: 330, h: 250 }];
    const rect = chooseInsetRect([], "bottomLeft", blocked, mapRect);
    expect(rect.x).toBe(960 - 12 - 330);
  });
  it("chooseInsetRect never hides the strongest marker when avoidable", () => {
    const mapRect = { x: 0, y: 0, w: 960, h: 720 };
    // Strongest marker sits in the bottom-left corner.
    const obstacles = [{ x: 60, y: 660, r: 16, scale: 70 }];
    const rect = chooseInsetRect(obstacles, "bottomLeft", [], mapRect);
    const hides = 60 + 16 > rect.x && 60 - 16 < rect.x + rect.w && 660 + 16 > rect.y && 660 - 16 < rect.y + rect.h;
    expect(hides).toBe(false);
  });
});

describe("tileSourceForView / tileUrlFor", () => {
  // 🗺️ Views are fitted exactly the way the report builder fits them.
  const viewFor = (lat: number, lon: number) => computeMapView([{ lat, lon }], 960, 720);
  it("selects OSM for a foreign epicentre outside GSI coverage (Aleutian M7.5, 51.6N/177.0E)", () => {
    expect(tileSourceForView(viewFor(51.6, 177.0), 960, 720)).toBe("osm");
  });
  it("selects OSM for Taiwan too (island centre lon ~121 is west of the coverage box, as in the bot)", () => {
    expect(tileSourceForView(viewFor(23.9, 120.9), 960, 720)).toBe("osm");
  });
  it("selects GSI for an in-coverage foreign epicentre (off Yonaguni, 24.3N/123.0E)", () => {
    expect(tileSourceForView(viewFor(24.3, 123.0), 960, 720)).toBe("gsi");
  });
  it("selects GSI for a domestic epicentre (Kumamoto)", () => {
    expect(tileSourceForView(viewFor(32.8, 130.7), 960, 720)).toBe("gsi");
  });
  it("builds per-source tile URLs", () => {
    expect(tileUrlFor("gsi", 9, 450, 200)).toBe("https://cyberjapandata.gsi.go.jp/xyz/pale/9/450/200.png");
    expect(tileUrlFor("osm", 9, 450, 200)).toBe("https://tile.openstreetmap.org/9/450/200.png");
  });
});

describe("mapCreditForSource", () => {
  it("keeps the GSI credit for GSI tiles", () => {
    expect(mapCreditForSource("地図: 国土地理院｜A.A.S 編集電文", "gsi")).toBe("地図: 国土地理院｜A.A.S 編集電文");
  });
  it("swaps only the map attribution for OSM tiles, keeping data credits", () => {
    expect(mapCreditForSource("地図: 国土地理院｜A.A.S 編集電文", "osm")).toBe(
      "地図: © OpenStreetMap contributors｜A.A.S 編集電文"
    );
    expect(mapCreditForSource("地図: 国土地理院 / 海岸線: Natural Earth｜A.A.S 編集電文", "osm")).toBe(
      "地図: © OpenStreetMap contributors / 海岸線: Natural Earth｜A.A.S 編集電文"
    );
  });
});

describe("quakeMapRenderable", () => {
  it("renders a hypocentre-only foreign quake (real Aleutian shape: points [], lat/lon present)", () => {
    expect(quakeMapRenderable([], { lat: 51.6, lon: 177.0 })).toBe(true);
  });
  it("renders a domestic quake with points, with or without a hypocentre", () => {
    const pts = [{ lat: 32.8, lon: 130.7 }];
    expect(quakeMapRenderable(pts, { lat: 32.8, lon: 130.7 })).toBe(true);
    expect(quakeMapRenderable(pts, null)).toBe(true);
  });
  it("produces no map when there are neither points nor a hypocentre", () => {
    expect(quakeMapRenderable([], null)).toBe(false);
  });
});

describe("useMagnitudeHero", () => {
  it("takes the magnitude hero for an observation-less foreign quake (real Aleutian shape)", () => {
    expect(useMagnitudeHero({ foreign: true, maxScale: -1, magnitude: 7.5 })).toBe(true);
  });
  it("keeps the intensity hero for foreign quakes WITH observations", () => {
    expect(useMagnitudeHero({ foreign: true, maxScale: 20, magnitude: 3.9 })).toBe(false);
  });
  it("keeps the intensity hero for domestic events, even without a scale", () => {
    expect(useMagnitudeHero({ foreign: false, maxScale: -1, magnitude: 5.0 })).toBe(false);
  });
  it("falls back to the intensity hero when the magnitude is unknown", () => {
    expect(useMagnitudeHero({ foreign: true, maxScale: -1, magnitude: null })).toBe(false);
    expect(useMagnitudeHero({ foreign: true, maxScale: -1, magnitude: undefined })).toBe(false);
  });
  it("is false for a missing record", () => {
    expect(useMagnitudeHero(null)).toBe(false);
    expect(useMagnitudeHero(undefined)).toBe(false);
  });
});

describe("fitFontSizeToWidth / ellipsizeToWidth", () => {
  // 📐 Fake measure: full-width glyphs are ~1em wide (close to bold
  // Noto Sans JP for Japanese text), half-width glyphs ~0.5em.
  const measure = (text: string, size: number) =>
    [...text].reduce((w, ch) => w + (ch.charCodeAt(0) > 0xff ? size : size / 2), 0);
  const PANEL_W = 284; // REPORT_PANEL_W - 36, the panel value width.

  it("keeps the base size when the value already fits", () => {
    expect(fitFontSizeToWidth(measure, "M7.5", 44, PANEL_W)).toBe(44);
  });

  it("shrinks instead of truncating: the Aleutian hypocentre fits whole at a smaller size", () => {
    const name = "アリューシャン列島ラット諸島"; // 14 full-width glyphs.
    const size = fitFontSizeToWidth(measure, name, 24, PANEL_W);
    expect(size).toBe(20); // 14 × 20 = 280 ≤ 284; at 24 it was 336.
    expect(measure(name, size)).toBeLessThanOrEqual(PANEL_W);
    // And the ellipsis fallback is not needed at the fitted size.
    expect(ellipsizeToWidth(measure, name, size, PANEL_W)).toBe(name);
  });

  it("never shrinks below the minimum size", () => {
    const long = "あ".repeat(40);
    expect(fitFontSizeToWidth(measure, long, 24, PANEL_W)).toBe(13);
    expect(fitFontSizeToWidth(measure, long, 24, PANEL_W, 16)).toBe(16);
  });

  it("ellipsises only when even the minimum size does not fit, and the result fits", () => {
    const long = "あ".repeat(40);
    const out = ellipsizeToWidth(measure, long, 13, PANEL_W);
    expect(out.endsWith("…")).toBe(true);
    expect(measure(out, 13)).toBeLessThanOrEqual(PANEL_W);
    expect(out.length).toBeLessThan(long.length);
  });

  it("leaves a fitting value untouched", () => {
    expect(ellipsizeToWidth(measure, "熊本県熊本地方", 24, PANEL_W)).toBe("熊本県熊本地方");
  });
});

describe("panel legend / overview layout", () => {
  // 📐 Worst-case panel item ends, derived from drawPanelItem's
  // height rule (17 + size + 10, or 17 + size + 24 with a note)
  // applied to the fixed item sequences in lib/map-render.ts:
  //   EEW (drawEewPanel): 56 + 49 (見出し 22) + 71 (最大震度 44)
  //     + 49 (発生時刻 22) + 51 (震源 24) + 51 (規模 24)
  //     + 51 (深さ 24) + 65 (対象地域 24, with note) = 443.
  //   Tsunami (drawTsunamiPanel): 56 + 49 (発表時刻 22)
  //     + 57 (発表種別 30) + 65 (対象区域 24, with note) = 227.
  // Adding a panel item means updating these pins.
  const EEW_ITEMS_END_MAX = 443;
  const TSUNAMI_ITEMS_END_MAX = 227;

  const legendRect = (itemsEnd: number, h: number): Rect => ({
    x: PANEL_OVERVIEW_RECT.x,
    y: panelLegendTop(itemsEnd),
    w: PANEL_OVERVIEW_RECT.w,
    h,
  });

  it("pins the overview rect to the historical panel-bottom band", () => {
    expect(PANEL_OVERVIEW_RECT).toEqual({ x: 978, y: 530, w: 284, h: 160 });
  });

  it("places the legend directly under the items", () => {
    expect(panelLegendTop(200)).toBe(200 + PANEL_LEGEND_GAP);
    expect(PANEL_LEGEND_GAP).toBeGreaterThan(0);
  });

  it("keeps the EEW legend clear of the overview inset at the worst-case item end", () => {
    const legend = legendRect(EEW_ITEMS_END_MAX, EEW_PANEL_LEGEND_H);
    expect(rectOverlapArea(legend, PANEL_OVERVIEW_RECT)).toBe(0);
    expect(legend.y + legend.h).toBeLessThanOrEqual(PANEL_OVERVIEW_RECT.y);
  });

  it("keeps the tsunami legend clear of the overview inset at the worst-case item end", () => {
    const legend = legendRect(TSUNAMI_ITEMS_END_MAX, TSUNAMI_PANEL_LEGEND_H);
    expect(rectOverlapArea(legend, PANEL_OVERVIEW_RECT)).toBe(0);
    expect(legend.y + legend.h).toBeLessThanOrEqual(PANEL_OVERVIEW_RECT.y);
  });
});
