import { describe, expect, it } from "vitest";
import {
  eewMatchKey,
  indexEewPolygons,
  normalizeEewAreaName,
  normalizeEewPolygons,
  normalizeStationPrefs,
  normalizeTsunamiZones,
  polygonAnchor,
  resolveEewAreaFills,
  resolveQuakePoints,
  resolveTsunamiCoastlines,
  resolveTsunamiZonePoints,
  stationCoordIndex,
} from "../js/lib/map-data.js";
describe("master-data shape normalisation", () => {
  it("accepts wrapped and bare shapes identically", () => {
    const bare = { "\u4ED9\u53F0\u5BAE\u57CE\u91CE\u533A\u4E94\u8F2A": "\u5BAE\u57CE\u770C" };
    expect(normalizeStationPrefs({ prefs: bare })).toEqual(normalizeStationPrefs(bare));
    const zones = { "\u5BAE\u57CE\u770C\u6CBF\u5CB8": { lat: 38.3, lon: 141.5 } };
    expect(normalizeTsunamiZones({ zones })).toEqual(normalizeTsunamiZones(zones));
    const regions = { "\u5BAE\u57CE\u770C\u5317\u90E8": { pref: "\u5BAE\u57CE\u770C", polygons: [] } };
    expect(normalizeEewPolygons({ regions })).toEqual(normalizeEewPolygons(regions));
    expect(normalizeStationPrefs(null)).toBeNull();
    expect(normalizeStationPrefs("x")).toBeNull();
  });
});
describe("stationCoordIndex / resolveQuakePoints", () => {
  const stations = {
    stations: [
      { addr: "\u4ED9\u53F0\u5BAE\u57CE\u91CE\u533A\u4E94\u8F2A", lat: 38.3, lon: 140.9 },
      { addr: "\u76DB\u5CA1\u5E02\u85AE\u5DDD", lat: 39.8, lon: 141.3 },
      { addr: "\u5EA7\u6A19\u306A\u3057", lat: "x", lon: 141.3 },
    ],
  };
  it("indexes only stations with valid coordinates", () => {
    const idx = stationCoordIndex(stations);
    expect(idx.size).toBe(2);
    expect(idx.get("\u4ED9\u53F0\u5BAE\u57CE\u91CE\u533A\u4E94\u8F2A")).toEqual({ lat: 38.3, lon: 140.9 });
  });
  const record = {
    points: [
      {
        pref: "\u5BAE\u57CE\u770C",
        addr: "\u4ED9\u53F0\u5BAE\u57CE\u91CE\u533A\u4E94\u8F2A",
        isArea: false,
        scale: 40,
      },
      {
        pref: "\u5BAE\u57CE\u770C",
        addr: "\u4ED9\u53F0\u5BAE\u57CE\u91CE\u533A\u4E94\u8F2A",
        isArea: false,
        scale: 45,
      },
      { pref: "\u5BAE\u57CE\u770C", addr: "\u5BAE\u57CE\u770C\u5317\u90E8", isArea: true, scale: 45 },
      { pref: "\u798F\u5CF6\u770C", addr: "\u672A\u77E5\u306E\u89B3\u6E2C\u70B9", isArea: false, scale: 30 },
      { pref: "\u5CA9\u624B\u770C", addr: "\u76DB\u5CA1\u5E02\u85AE\u5DDD", isArea: false, scale: -1 },
    ],
  };
  it("excludes area values, collapses duplicates at max, counts unresolved", () => {
    const { points, unresolved } = resolveQuakePoints(record, stationCoordIndex(stations));
    expect(points).toEqual([
      { name: "\u4ED9\u53F0\u5BAE\u57CE\u91CE\u533A\u4E94\u8F2A", scale: 45, lat: 38.3, lon: 140.9 },
    ]);
    expect(unresolved).toBe(1);
  });
});
describe("EEW area name matching", () => {
  it("normalises full-width digits and strips \u5730\u65B9", () => {
    expect(normalizeEewAreaName("\u6771\u4EAC\u90FD\uFF12\uFF13\u533A")).toBe("\u6771\u4EAC\u90FD23\u533A");
    expect(eewMatchKey("\u6771\u5317\u5730\u65B9\u5317\u90E8")).toBe("\u6771\u5317\u5317\u90E8");
    expect(eewMatchKey("\u5BAE\u57CE\u770C\u5317\u90E8")).toBe("\u5BAE\u57CE\u770C\u5317\u90E8");
  });
  const square = [
    [140.8, 38.2],
    [141, 38.2],
    [141, 38.4],
    [140.8, 38.4],
    [140.8, 38.2],
  ];
  const polyData = {
    regions: {
      "\u5BAE\u57CE\u770C\u5317\u90E8": { pref: "\u5BAE\u57CE\u770C", polygons: [[square]] },
      "\u6771\u4EAC\u90FD23\u533A": { pref: "\u6771\u4EAC\u90FD", polygons: [[square]] },
    },
  };
  it("indexes polygons and anchors at the ring average", () => {
    const idx = indexEewPolygons(polyData);
    expect(idx.entries).toHaveLength(2);
    const anchor = polygonAnchor([[square]]);
    expect(anchor?.lat).toBeCloseTo(38.28, 5);
    expect(anchor?.lon).toBeCloseTo(140.88, 5);
  });
  it("resolves fills by direct name, keeping max scale per area", () => {
    const eew = {
      areas: [
        { pref: "\u5BAE\u57CE\u770C", name: "\u5BAE\u57CE\u770C\u5317\u90E8", scale: 40, scaleTo: 40, arrival: null },
        { pref: "\u5BAE\u57CE\u770C", name: "\u5BAE\u57CE\u770C\u5317\u90E8", scale: 45, scaleTo: 99, arrival: null },
        {
          pref: "\u4E0D\u660E\u770C",
          name: "\u5B58\u5728\u3057\u306A\u3044\u5730\u57DF",
          scale: 30,
          scaleTo: 30,
          arrival: null,
        },
      ],
    };
    const { fills, unresolved } = resolveEewAreaFills(eew, indexEewPolygons(polyData), /* @__PURE__ */ new Map(), null);
    expect(fills).toHaveLength(1);
    expect(fills[0].scale).toBe(45);
    expect(fills[0].openEnded).toBe(true);
    expect(fills[0].polygons).not.toBeNull();
    expect(unresolved).toEqual(["\u5B58\u5728\u3057\u306A\u3044\u5730\u57DF"]);
  });
});
describe("tsunami resolution", () => {
  const tsunami = {
    time: "2026/11/28 07:10:00",
    cancelled: false,
    grade: "Warning",
    areas: [
      {
        name: "\u5BAE\u57CE\u770C\u6CBF\u5CB8",
        grade: "Warning",
        cancelled: false,
        maxHeight: "3m",
        maxHeightValue: 3,
        arrival: "07:40",
      },
      {
        name: "\u672A\u77E5\u306E\u533A\u57DF",
        grade: "Watch",
        cancelled: false,
        maxHeight: null,
        maxHeightValue: null,
        arrival: null,
      },
      {
        name: "\u89E3\u9664\u533A\u57DF",
        grade: "Watch",
        cancelled: true,
        maxHeight: null,
        maxHeightValue: null,
        arrival: null,
      },
    ],
    source: "a2s",
  };
  const coastline = {
    zones: {
      "\u5BAE\u57CE\u770C\u6CBF\u5CB8": [
        [
          [141, 38],
          [141.5, 38.5],
        ],
      ],
    },
  };
  const zones = { zones: { "\u5BAE\u57CE\u770C\u6CBF\u5CB8": { lat: 38.3, lon: 141.5 } } };
  it("resolves coastlines and reports unknown zones, skipping cancelled", () => {
    const { areas, unresolved } = resolveTsunamiCoastlines(tsunami, coastline, zones);
    expect(areas).toHaveLength(1);
    expect(areas[0].lines).toHaveLength(1);
    expect(unresolved).toEqual(["\u672A\u77E5\u306E\u533A\u57DF"]);
  });
  it("resolves zone points for the report map", () => {
    const { areas, unresolved } = resolveTsunamiZonePoints(tsunami, zones);
    expect(areas).toHaveLength(1);
    expect(areas[0]).toMatchObject({ name: "\u5BAE\u57CE\u770C\u6CBF\u5CB8", lat: 38.3, lon: 141.5 });
    expect(unresolved).toEqual(["\u672A\u77E5\u306E\u533A\u57DF"]);
  });
});
