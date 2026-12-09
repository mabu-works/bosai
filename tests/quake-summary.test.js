import { describe, expect, it } from "vitest";
import { intensityBandCounts } from "../js/lib/quake-summary.js";

// 📊 intensityBandCounts: 地震詳細の震度別区域数ストリップの集計。
// 地域の点（isArea）だけを数え、観測点は数えない
describe("intensityBandCounts", () => {
  const area = (addr, scale, pref = "\u5BAE\u57CE\u770C") => ({ pref, addr, isArea: true, scale });
  const station = (addr, scale, pref = "\u5BAE\u57CE\u770C") => ({ pref, addr, isArea: false, scale });

  it("counts areas per level with continuous bands from 1 to the observed max", () => {
    const bands = intensityBandCounts([
      area("\u5BAE\u57CE\u770C\u5317\u90E8", 40),
      area("\u5BAE\u57CE\u770C\u4E2D\u90E8", 30),
      area("\u798F\u5CF6\u770C\u4F1A\u6D25", 30, "\u798F\u5CF6\u770C"),
      station("\u4ED9\u53F0\u5BAE\u57CE\u91CE\u533A\u4E94\u8F2A", 40),
    ]);
    expect(bands).toEqual([
      { scale: 10, label: "1", count: 0 },
      { scale: 20, label: "2", count: 0 },
      { scale: 30, label: "3", count: 2 },
      { scale: 40, label: "4", count: 1 },
    ]);
  });

  it("dedupes the same area at its maximum scale", () => {
    const bands = intensityBandCounts([
      area("\u5BAE\u57CE\u770C\u5317\u90E8", 30),
      area("\u5BAE\u57CE\u770C\u5317\u90E8", 40),
    ]);
    expect(bands?.at(-1)).toEqual({ scale: 40, label: "4", count: 1 });
    expect(bands?.reduce((sum, b) => sum + b.count, 0)).toBe(1);
  });

  it("fills zero counts through 5-weak and 5-strong up to the observed max", () => {
    const bands = intensityBandCounts([
      area("\u5BAE\u57CE\u770C\u5317\u90E8", 50),
      area("\u5BAE\u57CE\u770C\u4E2D\u90E8", 10),
    ]);
    expect(bands?.map((b) => b.scale)).toEqual([10, 20, 30, 40, 45, 50]);
    expect(bands?.map((b) => b.count)).toEqual([1, 0, 0, 0, 0, 1]);
    expect(bands?.[4].label).toBe("5\u5F31");
    expect(bands?.[5].label).toBe("5\u5F37");
  });

  it("uses the prefecture name when an area point has no addr", () => {
    const bands = intensityBandCounts([{ pref: "\u5BAE\u57CE\u770C", addr: "", isArea: true, scale: 30 }]);
    expect(bands?.at(-1)).toEqual({ scale: 30, label: "3", count: 1 });
  });

  it("ignores area points without a valid scale", () => {
    expect(
      intensityBandCounts([area("\u5BAE\u57CE\u770C\u5317\u90E8", -1), area("\u5BAE\u57CE\u770C\u4E2D\u90E8", 0)]),
    ).toBeNull();
  });

  it("returns null when there are no area points to count", () => {
    expect(intensityBandCounts([])).toBeNull();
    expect(intensityBandCounts([station("\u4ED9\u53F0\u5BAE\u57CE\u91CE\u533A\u4E94\u8F2A", 40)])).toBeNull();
    expect(intensityBandCounts(null)).toBeNull();
    expect(intensityBandCounts(undefined)).toBeNull();
  });
});
