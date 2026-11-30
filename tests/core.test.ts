/* Tests: lib/core.ts — time parsing/formatting, labels, radar freshness. */

import { describe, expect, it } from "vitest";
import {
  GRADE_LABELS,
  TSUNAMI_LABELS,
  coordLabel,
  depthLabel,
  fmtTime,
  formatRound,
  formatTemp,
  haversineKm,
  maxScaleText,
  numOrNull,
  parseJmaTime14,
  parseJstTime,
  parseNowcastTargets,
  radarFreshness,
  scaleLabel,
  scaleStyle,
  showScaleBadge,
  strongestTsunamiArea,
  tsunamiDisplayGrade,
  tsunamiGradeLabel,
  warningsAreStale,
} from "@/lib/core";

describe("parseJstTime", () => {
  it("parses a JST timestamp", () => {
    const d = parseJstTime("2026/11/28 07:05:00");
    expect(d).not.toBeNull();
    expect(d!.getFullYear()).toBe(2026);
    expect(d!.getMonth()).toBe(10);
    expect(d!.getDate()).toBe(28);
    expect(d!.getHours()).toBe(7);
    expect(d!.getMinutes()).toBe(5);
  });
  it("rejects garbage", () => {
    expect(parseJstTime("not a time")).toBeNull();
    expect(parseJstTime("")).toBeNull();
    expect(parseJstTime(null)).toBeNull();
    expect(parseJstTime(123)).toBeNull();
  });
});

describe("fmtTime", () => {
  it("formats as M/D HH:MM", () => {
    expect(fmtTime(parseJstTime("2026/11/28 07:05:00"))).toBe("11/28 07:05");
    expect(fmtTime(null)).toBe("");
  });
});

describe("scaleLabel / scaleStyle", () => {
  it("labels the JMA classes", () => {
    expect(scaleLabel(10)).toBe("1");
    expect(scaleLabel(45)).toBe("5弱");
    expect(scaleLabel(50)).toBe("5強");
    expect(scaleLabel(55)).toBe("6弱");
    expect(scaleLabel(60)).toBe("6強");
    expect(scaleLabel(70)).toBe("7");
  });
  it("labels unknown intensities as 不明", () => {
    expect(scaleLabel(-1)).toBe("不明");
    expect(scaleLabel(0)).toBe("不明");
  });
  it("picks the colour band at or below the value", () => {
    expect(scaleStyle(45).color).toBe(scaleStyle(45).color);
    expect(scaleStyle(47).color).toBe(scaleStyle(45).color);
    expect(scaleStyle(-1).cls).toBe("scale-unknown");
  });
});

describe("maxScaleText", () => {
  it("reads 最大震度 for observed events", () => {
    expect(maxScaleText(45)).toBe("最大震度 5弱");
    expect(maxScaleText(10)).toBe("最大震度 1");
  });
  it("reads 震度観測なし for observation-less events (foreign maxScale -1), never 最大震度 不明", () => {
    // 📌 The detail headline omits the badge for these events, so this
    // wording is the only max-intensity statement on the page.
    expect(maxScaleText(-1)).toBe("震度観測なし");
  });
});

describe("depthLabel", () => {
  it("handles the sentinels", () => {
    // 📌 The label is the value only: callers supply the 「深さ」 prefix,
    // so the unknown case must not repeat it (「深さ深さ不明」 regression).
    expect(depthLabel(null)).toBe("不明");
    expect(depthLabel(undefined)).toBe("不明");
    expect(depthLabel(-1)).toBe("不明");
    expect(depthLabel(0)).toBe("ごく浅い");
    expect(depthLabel(10)).toBe("約10km");
  });
});

describe("coordLabel", () => {
  it("formats northern/eastern coordinates", () => {
    expect(coordLabel(51.6, 177)).toBe("北緯51.6度 東経177度");
    expect(coordLabel(35.6895, 139.6917)).toBe("北緯35.69度 東経139.69度");
  });
  it("formats southern/western coordinates", () => {
    expect(coordLabel(-33.86, -70.67)).toBe("南緯33.86度 西経70.67度");
  });
  it("is empty when a coordinate is missing or invalid", () => {
    expect(coordLabel(null, 139.7)).toBe("");
    expect(coordLabel(35.7, undefined)).toBe("");
    expect(coordLabel(NaN, 139.7)).toBe("");
  });
});

describe("TSUNAMI_LABELS", () => {
  it("covers the Checking kind carried by foreign telegrams", () => {
    expect(TSUNAMI_LABELS["Checking"]).toBe("津波の有無は調査中");
  });
  it("covers every tsunami kind the hub can emit", () => {
    // 📌 A.A.S の変換器が出し得る tsunamiKind の全集合: P2P の
    // domesticTsunami 原文 (None / Checking / NonEffective /
    // Forecast / Advisory / Warning)、DMDSS のコメント判定
    // (None / Checking / Forecast / Warning / Advisory /
    // Unknown)、国外ソース (None / Warning / Unknown) の和集合。
    // 欠けると詳細ページなどで津波の行が無言で消える (判断記録 #9)
    const HUB_TSUNAMI_KINDS = [
      "None",
      "Checking",
      "NonEffective",
      "Forecast",
      "Advisory",
      "Warning",
      "Unknown",
    ];
    for (const kind of HUB_TSUNAMI_KINDS) {
      expect(TSUNAMI_LABELS[kind], kind).toBeTruthy();
    }
  });
  it("renders NonEffective as no tsunami concern, like None", () => {
    // 📌 NonEffective は気象庁の「この地震による津波の心配はあり
    // ません」が確定した状態で、None と同じ表示にする
    expect(TSUNAMI_LABELS["NonEffective"]).toBe("津波の心配なし");
    expect(TSUNAMI_LABELS["NonEffective"]).toBe(TSUNAMI_LABELS["None"]);
  });
});

describe("GRADE_LABELS", () => {
  it("covers every tsunami grade the hub can emit", () => {
    // 📌 A.A.S の津波電文グレードの全集合 (判断記録 #9 の語彙)。
    // 区域レベルの Forecast が欠けると、津波予報のみの発表で区域表
    // の種別欄に生の英語 "Forecast" が出る (判断記録 #11)。
    const HUB_TSUNAMI_GRADES = ["MajorWarning", "Warning", "Watch", "Forecast"];
    for (const grade of HUB_TSUNAMI_GRADES) {
      expect(GRADE_LABELS[grade], grade).toBeTruthy();
    }
  });
  it("labels Forecast as 津波予報", () => {
    expect(GRADE_LABELS["Forecast"]).toBe("津波予報");
  });
});

describe("tsunamiDisplayGrade / tsunamiGradeLabel", () => {
  const area = (grade: string, extra: Partial<{ cancelled: boolean; maxHeightValue: number | null }> = {}) => ({
    name: "区域",
    grade,
    maxHeightValue: extra.maxHeightValue ?? null,
    cancelled: extra.cancelled ?? false,
  });
  it("uses a known event grade as-is", () => {
    expect(tsunamiDisplayGrade("Warning", [area("Forecast")])).toBe("Warning");
    expect(tsunamiGradeLabel("Warning", [area("Forecast")])).toBe("津波警報");
  });
  it("derives 津波予報 for a forecast-only announcement (event grade Unknown)", () => {
    // 📌 2026-11-30 13:00 の実イベント形: イベントレベルは
    // "Unknown"、31区域すべて Forecast。
    const areas = Array.from({ length: 31 }, () => area("Forecast", { maxHeightValue: 0.2 }));
    expect(tsunamiDisplayGrade("Unknown", areas)).toBe("Forecast");
    expect(tsunamiGradeLabel("Unknown", areas)).toBe("津波予報");
  });
  it("derives the highest-ranked area grade on mixed areas", () => {
    const areas = [area("Forecast"), area("Watch"), area("Forecast")];
    expect(tsunamiDisplayGrade("Unknown", areas)).toBe("Watch");
    expect(tsunamiGradeLabel("Unknown", areas)).toBe("津波注意報");
    expect(tsunamiDisplayGrade(undefined, areas)).toBe("Watch");
    expect(tsunamiDisplayGrade("Garbage", areas)).toBe("Watch");
  });
  it("ignores cancelled areas when deriving", () => {
    const areas = [area("Warning", { cancelled: true }), area("Forecast")];
    expect(tsunamiDisplayGrade("Unknown", areas)).toBe("Forecast");
  });
  it("returns null when nothing can be derived (callers fall back to 津波情報)", () => {
    expect(tsunamiDisplayGrade("Unknown", [])).toBeNull();
    expect(tsunamiGradeLabel("Unknown", [])).toBeNull();
    expect(tsunamiDisplayGrade(null, [area("Garbage")])).toBeNull();
  });
});

describe("strongestTsunamiArea", () => {
  const area = (name: string, grade: string, maxHeightValue: number | null, cancelled = false) => ({
    name,
    grade,
    maxHeightValue,
    cancelled,
  });
  it("returns the unique maximum by grade rank", () => {
    const areas = [area("A", "Forecast", 0.2), area("B", "Watch", null), area("C", "Forecast", 0.2)];
    expect(strongestTsunamiArea(areas)?.name).toBe("B");
  });
  it("breaks a grade tie by height value", () => {
    const areas = [area("A", "Watch", 1), area("B", "Watch", 3), area("C", "Forecast", 5)];
    expect(strongestTsunamiArea(areas)?.name).toBe("B");
  });
  it("returns null on a full tie instead of naming an arbitrary area", () => {
    // 📌 2026-11-30 の津波予報: 31区域すべて Forecast / 0.2m未満。
    // 先頭の区域を「最も強い区域」と表示していた。
    const areas = Array.from({ length: 31 }, (_, i) => area(`区域${i}`, "Forecast", 0.2));
    expect(strongestTsunamiArea(areas)).toBeNull();
  });
  it("ignores cancelled areas and handles empty input", () => {
    expect(strongestTsunamiArea([area("A", "Warning", 5, true), area("B", "Forecast", 0.2)])?.name).toBe("B");
    expect(strongestTsunamiArea([])).toBeNull();
    expect(strongestTsunamiArea([area("A", "Warning", 5, true)])).toBeNull();
  });
});

describe("showScaleBadge", () => {
  it("hides the badge for observation-less events (maxScale < 0)", () => {
    expect(showScaleBadge(-1)).toBe(false);
  });
  it("shows the badge for observed intensities", () => {
    expect(showScaleBadge(10)).toBe(true);
    expect(showScaleBadge(70)).toBe(true);
    expect(showScaleBadge(0)).toBe(true);
  });
});

describe("warningsAreStale", () => {
  // 📌 Fixed "now": 2026-11-30 12:00 JST.
  const NOW = new Date("2026-11-30T12:00:00+09:00").getTime();
  const w = (reportDatetime: string | null, updatedAt: string | null = null) => ({ reportDatetime, updatedAt });
  it("flags the frozen pre-migration snapshot as stale", () => {
    // 📌 実データ形: reportDatetime が 2026-05-27/28 で凍結。
    const frozen = [w("2026-05-28T04:01:00+09:00"), w("2026-05-27T18:30:00+09:00")];
    expect(warningsAreStale(frozen, NOW)).toBe(true);
  });
  it("passes when the newest event is within 24 hours", () => {
    const mixed = [w("2026-05-28T04:01:00+09:00"), w("2026-11-30T06:00:00+09:00")];
    expect(warningsAreStale(mixed, NOW)).toBe(false);
  });
  it("accepts JST-format timestamps", () => {
    expect(warningsAreStale([w("2026/11/29 13:00:00")], NOW)).toBe(false);
    expect(warningsAreStale([w("2026/11/29 11:59:59")], NOW)).toBe(true);
  });
  it("treats exactly 24 hours old as fresh, older as stale", () => {
    expect(warningsAreStale([w("2026-11-29T12:00:00+09:00")], NOW)).toBe(false);
    expect(warningsAreStale([w("2026-11-29T11:59:59+09:00")], NOW)).toBe(true);
  });
  it("falls back to updatedAt when reportDatetime is unusable", () => {
    expect(warningsAreStale([w("", "2026-11-30T02:00:00.000Z")], NOW)).toBe(false);
    expect(warningsAreStale([w("not a date", "2026-11-20T02:00:00.000Z")], NOW)).toBe(true);
  });
  it("cannot vouch for data with no readable timestamp", () => {
    expect(warningsAreStale([w("", "")], NOW)).toBe(true);
    expect(warningsAreStale([], NOW)).toBe(false);
  });
});

describe("numOrNull", () => {
  it("accepts numbers and numeric strings only", () => {
    expect(numOrNull(3.5)).toBe(3.5);
    expect(numOrNull("42")).toBe(42);
    expect(numOrNull("abc")).toBeNull();
    expect(numOrNull(null)).toBeNull();
    expect(numOrNull(undefined)).toBeNull();
    expect(numOrNull(NaN)).toBeNull();
  });
});

describe("haversineKm", () => {
  it("measures Tokyo–Osaka at roughly 400 km", () => {
    const km = haversineKm(35.6812, 139.7671, 34.6937, 135.5023);
    expect(km).toBeGreaterThan(380);
    expect(km).toBeLessThan(420);
  });
  it("is zero for the same point", () => {
    expect(haversineKm(35, 139, 35, 139)).toBe(0);
  });
});

describe("parseJmaTime14", () => {
  it("interprets the 14 digits as UTC, not JST", () => {
    const d = parseJmaTime14("20261122010000");
    expect(d).not.toBeNull();
    expect(d!.getTime()).toBe(Date.UTC(2026, 10, 22, 1, 0, 0));
  });
  it("rejects malformed input", () => {
    expect(parseJmaTime14("2026112201000")).toBeNull();
    expect(parseJmaTime14("2026-11-22")).toBeNull();
    expect(parseJmaTime14(null)).toBeNull();
  });
});

describe("parseNowcastTargets / radarFreshness", () => {
  it("takes the first targetTimes entry", () => {
    const t = parseNowcastTargets([
      { basetime: "20261122005500", validtime: "20261122010000" },
      { basetime: "20261122005000", validtime: "20261122005500" },
    ]);
    expect(t?.basetime).toBe("20261122005500");
    expect(t?.validtime).toBe("20261122010000");
    expect(t?.valid.getTime()).toBe(Date.UTC(2026, 10, 22, 1, 0, 0));
  });
  it("returns null for empty data", () => {
    expect(parseNowcastTargets([])).toBeNull();
    expect(parseNowcastTargets(null)).toBeNull();
  });
  it("flags frames older than 20 minutes as stale", () => {
    const now = Date.UTC(2026, 10, 22, 2, 0, 0);
    const fresh = radarFreshness(new Date(now - 10 * 60_000), now);
    expect(fresh.ageMin).toBe(10);
    expect(fresh.stale).toBe(false);
    const stale = radarFreshness(new Date(now - 30 * 60_000), now);
    expect(stale.stale).toBe(true);
    expect(radarFreshness(null, now).text).toBe("");
  });
});

describe("formatTemp / formatRound", () => {
  it("renders one decimal for temperatures and — for missing", () => {
    expect(formatTemp(21.26)).toBe("21.3°");
    expect(formatTemp(null)).toBe("—");
    expect(formatRound(3.6)).toBe("4");
    expect(formatRound(undefined)).toBe("—");
  });
});
