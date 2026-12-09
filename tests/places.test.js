import { describe, expect, it } from "vitest";
import {
  buildGeocodingUrl,
  eewLocalForecasts,
  localMeasuredScale,
  normalizePlace,
  parseGeocodingResults,
  parsePlaces,
} from "../js/lib/places.js";
const place = {
  name: "\u81EA\u5B85",
  lat: 38.27,
  lon: 140.87,
  city: "\u4ED9\u53F0\u5E02",
  pref: "\u5BAE\u57CE\u770C",
  area: "\u5BAE\u57CE\u770C\u4E2D\u90E8",
};
describe("place normalisation / storage parsing", () => {
  it("keeps well-formed places and drops malformed ones", () => {
    expect(normalizePlace(place)).toEqual(place);
    expect(normalizePlace({ name: "x", lat: "abc", lon: 140 })).toBeNull();
    expect(normalizePlace({ name: "x", lat: 91, lon: 140 })).toBeNull();
    expect(normalizePlace({ name: "", lat: 38, lon: 140 })).toBeNull();
    expect(normalizePlace(null)).toBeNull();
    expect(parsePlaces(JSON.stringify([place, { bad: true }]))).toEqual([place]);
    expect(parsePlaces("not json")).toEqual([]);
    expect(parsePlaces(null)).toEqual([]);
  });
});
describe("geocoding", () => {
  it("builds the Open-Meteo search URL for Japan", () => {
    const url = new URL(buildGeocodingUrl("\u9AD8\u5D0E\u99C5"));
    expect(url.searchParams.get("name")).toBe("\u9AD8\u5D0E\u99C5");
    expect(url.searchParams.get("language")).toBe("ja");
    expect(url.searchParams.get("countryCode")).toBe("JP");
  });
  it("parses results into places with labels", () => {
    const results = parseGeocodingResults({
      results: [
        {
          name: "\u9AD8\u5D0E\u5E02",
          latitude: 36.32,
          longitude: 139,
          admin1: "\u7FA4\u99AC\u770C",
          admin2: "\u9AD8\u5D0E\u5E02",
        },
        { name: "\u58CA\u308C\u305F\u7D50\u679C" },
      ],
    });
    expect(results).toHaveLength(1);
    expect(results[0].name).toBe("\u9AD8\u5D0E\u5E02");
    expect(results[0].pref).toBe("\u7FA4\u99AC\u770C");
    expect(results[0].label).toContain("\u9AD8\u5D0E\u5E02");
    expect(parseGeocodingResults(null)).toEqual([]);
  });
});
describe("localMeasuredScale", () => {
  const quake = {
    points: [
      {
        pref: "\u5BAE\u57CE\u770C",
        addr: "\u4ED9\u53F0\u5E02\u5BAE\u57CE\u91CE\u533A\u4E94\u8F2A",
        isArea: false,
        scale: 40,
      },
      {
        pref: "\u5BAE\u57CE\u770C",
        addr: "\u4ED9\u53F0\u5E02\u9752\u8449\u533A\u672C\u753A",
        isArea: false,
        scale: 45,
      },
      { pref: "\u5BAE\u57CE\u770C", addr: "\u5BAE\u57CE\u770C\u4E2D\u90E8", isArea: true, scale: 50 },
      { pref: "\u5CA9\u624B\u770C", addr: "\u76DB\u5CA1\u5E02\u85AE\u5DDD", isArea: false, scale: 30 },
    ],
  };
  it("takes the max over measured points in the place's city (no estimation)", () => {
    expect(localMeasuredScale(quake, place)).toBe(45);
  });
  it("ignores area values and other cities", () => {
    const other = { ...place, city: "\u77F3\u5DFB\u5E02" };
    expect(localMeasuredScale(quake, other)).toBeNull();
    expect(localMeasuredScale(quake, { ...place, city: "" })).toBeNull();
    expect(localMeasuredScale(null, place)).toBeNull();
  });
});
describe("eewLocalForecasts", () => {
  const eew = {
    areas: [
      { pref: "\u5BAE\u57CE\u770C", name: "\u5BAE\u57CE\u770C\u4E2D\u90E8", scale: 45, scaleTo: 45, arrival: null },
      { pref: "\u5BAE\u57CE\u770C", name: "\u5BAE\u57CE\u770C\u5317\u90E8", scale: 40, scaleTo: 40, arrival: null },
      {
        pref: "\u5CA9\u624B\u770C",
        name: "\u5CA9\u624B\u770C\u6CBF\u5CB8\u5317\u90E8",
        scale: 30,
        scaleTo: 30,
        arrival: null,
      },
    ],
  };
  it("matches the exact subdivision name first", () => {
    const out = eewLocalForecasts(eew, [place]);
    expect(out).toEqual([
      { place: "\u81EA\u5B85", scale: 45, areaName: "\u5BAE\u57CE\u770C\u4E2D\u90E8", pref: "\u5BAE\u57CE\u770C" },
    ]);
  });
  it("falls back to the prefecture maximum when several areas share the prefecture", () => {
    const p2 = { ...place, name: "\u5B9F\u5BB6", area: "" };
    const out = eewLocalForecasts(eew, [p2]);
    expect(out[0].scale).toBe(45);
    expect(out[0].areaName).toBe("\u5BAE\u57CE\u770C\u4E2D\u90E8");
  });
  it("uses the single prefecture area when only one exists", () => {
    const p3 = { ...place, name: "\u76DB\u5CA1\u306E\u5BB6", pref: "\u5CA9\u624B\u770C", area: "" };
    const out = eewLocalForecasts(eew, [p3]);
    expect(out[0].areaName).toBe("\u5CA9\u624B\u770C\u6CBF\u5CB8\u5317\u90E8");
  });
  it("omits places with no matching area", () => {
    const p4 = { ...place, name: "\u5927\u962A\u306E\u5BB6", pref: "\u5927\u962A\u5E9C", area: "" };
    expect(eewLocalForecasts(eew, [p4])).toEqual([]);
    expect(eewLocalForecasts(null, [place])).toEqual([]);
  });
});
