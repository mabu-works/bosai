import { describe, expect, it } from "vitest";
import {
  cappedItems,
  GRADE_LABELS,
  TSUNAMI_LABELS,
  TSUNAMI_TERMS,
  tsunamiKindLabel,
  tsunamiKindTerm,
  quakeKindLabel,
  coordLabel,
  depthLabel,
  fmtTime,
  fmtTimeJst,
  formatRound,
  formatTemp,
  haversineKm,
  maxScaleText,
  numOrNull,
  parseAnyTime,
  parseJmaTime14,
  parseJstTime,
  parseNowcastTargets,
  radarFreshness,
  scaleLabel,
  scaleStyle,
  showScaleBadge,
  strongestTsunamiArea,
  tsunamiBannerVisible,
  tsunamiDisplayGrade,
  tsunamiGradeLabel,
  warningsAreStale,
} from "../js/lib/core.js";
describe("parseJstTime", () => {
  it("parses a JST timestamp", () => {
    const d = parseJstTime("2026/11/28 07:05:00");
    expect(d).not.toBeNull();
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(10);
    expect(d.getDate()).toBe(28);
    expect(d.getHours()).toBe(7);
    expect(d.getMinutes()).toBe(5);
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
describe("fmtTimeJst / parseAnyTime (\u5224\u65AD\u8A18\u9332 #21)", () => {
  it("formats in JST even for a UTC instant (the label \u65E5\u672C\u6642\u9593 must be true)", () => {
    expect(fmtTimeJst(/* @__PURE__ */ new Date("2026-12-03T05:56:00.000Z"))).toBe("12/3 14:56");
    expect(fmtTimeJst(/* @__PURE__ */ new Date("2026-11-27T22:05:00.000Z"))).toBe("11/28 07:05");
    expect(fmtTimeJst(null)).toBe("");
  });
  it("parses both the JST text form and ISO 8601 to the same instant", () => {
    const jst = parseAnyTime("2026/11/28 07:05:00");
    const iso = parseAnyTime("2026-11-27T22:05:00.000Z");
    expect(jst).not.toBeNull();
    expect(iso).not.toBeNull();
    expect(iso.getTime()).toBe(jst.getTime());
    expect(parseAnyTime("not a time")).toBeNull();
    expect(parseAnyTime(null)).toBeNull();
    expect(parseAnyTime("")).toBeNull();
  });
});
describe("scaleLabel / scaleStyle", () => {
  it("labels the JMA classes", () => {
    expect(scaleLabel(10)).toBe("1");
    expect(scaleLabel(45)).toBe("5\u5F31");
    expect(scaleLabel(50)).toBe("5\u5F37");
    expect(scaleLabel(55)).toBe("6\u5F31");
    expect(scaleLabel(60)).toBe("6\u5F37");
    expect(scaleLabel(70)).toBe("7");
  });
  it("labels unknown intensities as \u4E0D\u660E", () => {
    expect(scaleLabel(-1)).toBe("\u4E0D\u660E");
    expect(scaleLabel(0)).toBe("\u4E0D\u660E");
  });
  it("picks the colour band at or below the value", () => {
    expect(scaleStyle(45).color).toBe(scaleStyle(45).color);
    expect(scaleStyle(47).color).toBe(scaleStyle(45).color);
    expect(scaleStyle(-1).cls).toBe("scale-unknown");
  });
});
describe("maxScaleText", () => {
  it("reads \u6700\u5927\u9707\u5EA6 for observed events", () => {
    expect(maxScaleText(45)).toBe("\u6700\u5927\u9707\u5EA6 5\u5F31");
    expect(maxScaleText(10)).toBe("\u6700\u5927\u9707\u5EA6 1");
  });
  it("reads \u9707\u5EA6\u89B3\u6E2C\u306A\u3057 for observation-less events (foreign maxScale -1), never \u6700\u5927\u9707\u5EA6 \u4E0D\u660E", () => {
    expect(maxScaleText(-1)).toBe("\u9707\u5EA6\u89B3\u6E2C\u306A\u3057");
  });
});
describe("depthLabel", () => {
  it("handles the sentinels", () => {
    expect(depthLabel(null)).toBe("\u4E0D\u660E");
    expect(depthLabel(void 0)).toBe("\u4E0D\u660E");
    expect(depthLabel(-1)).toBe("\u4E0D\u660E");
    expect(depthLabel(0)).toBe("\u3054\u304F\u6D45\u3044");
    expect(depthLabel(10)).toBe("\u7D0410km");
  });
});
describe("coordLabel", () => {
  it("formats northern/eastern coordinates", () => {
    expect(coordLabel(51.6, 177)).toBe("\u5317\u7DEF51.6\u5EA6 \u6771\u7D4C177\u5EA6");
    expect(coordLabel(35.6895, 139.6917)).toBe("\u5317\u7DEF35.69\u5EA6 \u6771\u7D4C139.69\u5EA6");
  });
  it("formats southern/western coordinates", () => {
    expect(coordLabel(-33.86, -70.67)).toBe("\u5357\u7DEF33.86\u5EA6 \u897F\u7D4C70.67\u5EA6");
  });
  it("is empty when a coordinate is missing or invalid", () => {
    expect(coordLabel(null, 139.7)).toBe("");
    expect(coordLabel(35.7, void 0)).toBe("");
    expect(coordLabel(NaN, 139.7)).toBe("");
  });
});
describe("TSUNAMI_LABELS", () => {
  it("covers the Checking kind carried by foreign telegrams", () => {
    expect(TSUNAMI_LABELS["Checking"]).toBe("\u8ABF\u67FB\u4E2D");
  });
  it("covers every tsunami kind the hub can emit", () => {
    const HUB_TSUNAMI_KINDS = ["None", "Checking", "NonEffective", "Forecast", "Advisory", "Warning", "Unknown"];
    for (const kind of HUB_TSUNAMI_KINDS) {
      expect(TSUNAMI_LABELS[kind], kind).toBeTruthy();
      expect(TSUNAMI_TERMS[kind], kind).toBeTruthy();
    }
  });
  it("matches the Aegis Bot canon wording for every value, in both forms", () => {
    const CANON = {
      None: {
        embed: "\u6D25\u6CE2\u306E\u5FC3\u914D\u306F\u3042\u308A\u307E\u305B\u3093",
        term: "\u5FC3\u914D\u306A\u3057",
      },
      NonEffective: {
        embed:
          "\u82E5\u5E72\u306E\u6D77\u9762\u5909\u52D5\u304C\u4E88\u60F3\u3055\u308C\u307E\u3059\u304C\u3001\u6D25\u6CE2\u88AB\u5BB3\u306E\u5FC3\u914D\u306F\u3042\u308A\u307E\u305B\u3093",
        term: "\u82E5\u5E72\u306E\u6D77\u9762\u5909\u52D5\uFF08\u5FC3\u914D\u306A\u3057\uFF09",
      },
      Forecast: {
        embed: "\u82E5\u5E72\u306E\u6D77\u9762\u5909\u52D5\u306E\u53EF\u80FD\u6027\u304C\u3042\u308A\u307E\u3059",
        term: "\u82E5\u5E72\u306E\u6D77\u9762\u5909\u52D5",
      },
      Advisory: {
        embed: "\u6D25\u6CE2\u6CE8\u610F\u5831\u304C\u767A\u8868\u3055\u308C\u3066\u3044\u307E\u3059",
        term: "\u6D25\u6CE2\u6CE8\u610F\u5831",
      },
      Warning: {
        embed: "\u6D25\u6CE2\u8B66\u5831\u304C\u767A\u8868\u3055\u308C\u3066\u3044\u307E\u3059",
        term: "\u6D25\u6CE2\u8B66\u5831",
      },
      Checking: { embed: "\u8ABF\u67FB\u4E2D", term: "\u8ABF\u67FB\u4E2D" },
      Unknown: { embed: "\u8ABF\u67FB\u4E2D", term: "\u8ABF\u67FB\u4E2D" },
    };
    for (const [kind, texts] of Object.entries(CANON)) {
      expect(TSUNAMI_LABELS[kind], kind).toBe(texts.embed);
      expect(TSUNAMI_TERMS[kind], kind).toBe(texts.term);
      expect(tsunamiKindLabel(kind), kind).toBe(texts.embed);
      expect(tsunamiKindTerm(kind), kind).toBe(texts.term);
    }
  });
  it("keeps NonEffective distinct from None, as the bot canon does", () => {
    expect(TSUNAMI_LABELS["NonEffective"]).not.toBe(TSUNAMI_LABELS["None"]);
  });
  it("reads a foreign Unknown as no information, never as under investigation", () => {
    expect(tsunamiKindLabel("Unknown", true)).toBe("\u60C5\u5831\u306A\u3057");
    expect(tsunamiKindTerm("Unknown", true)).toBe("\u60C5\u5831\u306A\u3057");
    expect(tsunamiKindLabel("Unknown", false)).toBe("\u8ABF\u67FB\u4E2D");
  });
  it("falls back to the Unknown wording for out-of-table values", () => {
    expect(tsunamiKindLabel("SomethingNew")).toBe("\u8ABF\u67FB\u4E2D");
    expect(tsunamiKindTerm("SomethingNew")).toBe("\u8ABF\u67FB\u4E2D");
    expect(tsunamiKindTerm(null)).toBeNull();
    expect(tsunamiKindTerm(void 0)).toBeNull();
  });
});
describe("tsunamiBannerVisible", () => {
  const issued = "2026/11/30 13:00:00";
  const issuedMs = parseJstTime(issued).getTime();
  it("shows an active banner within 24 hours of issue", () => {
    expect(tsunamiBannerVisible({ time: issued, cancelled: false }, issuedMs)).toBe(true);
    expect(tsunamiBannerVisible({ time: issued, cancelled: false }, issuedMs + 24 * 60 * 6e4)).toBe(true);
  });
  it("hides the banner after 24 hours (the ended 2026-11-30 forecast case)", () => {
    const onDec2 = parseJstTime("2026/12/02 13:35:00").getTime();
    expect(tsunamiBannerVisible({ time: issued, cancelled: false }, onDec2)).toBe(false);
    expect(tsunamiBannerVisible({ time: issued, cancelled: false }, issuedMs + 24 * 60 * 6e4 + 1)).toBe(false);
  });
  it("never shows cancelled, missing or unparseable values as active", () => {
    expect(tsunamiBannerVisible({ time: issued, cancelled: true }, issuedMs)).toBe(false);
    expect(tsunamiBannerVisible(null, issuedMs)).toBe(false);
    expect(tsunamiBannerVisible({ time: "not-a-time", cancelled: false }, issuedMs)).toBe(false);
  });
  it("allows a 60-second future skew only", () => {
    expect(tsunamiBannerVisible({ time: issued, cancelled: false }, issuedMs - 6e4)).toBe(true);
    expect(tsunamiBannerVisible({ time: issued, cancelled: false }, issuedMs - 60001)).toBe(false);
  });
});
describe("quakeKindLabel", () => {
  it("labels foreign events as overseas quake information", () => {
    expect(quakeKindLabel({ foreign: true, issueType: "Foreign" })).toBe("\u56FD\u5916\u5730\u9707\u60C5\u5831");
    expect(quakeKindLabel({ foreign: true, issueType: "ScalePrompt" })).toBe("\u56FD\u5916\u5730\u9707\u60C5\u5831");
    expect(quakeKindLabel({ foreign: true, types: ["ScalePrompt"] })).toBe("\u56FD\u5916\u5730\u9707\u60C5\u5831");
  });
  it("labels a prompt-only stage as an intensity flash report", () => {
    expect(quakeKindLabel({ foreign: false, issueType: "ScalePrompt" })).toBe("\u9707\u5EA6\u901F\u5831");
    expect(quakeKindLabel({ foreign: false, types: ["ScalePrompt"] })).toBe("\u9707\u5EA6\u901F\u5831");
    expect(quakeKindLabel({ foreign: false, types: ["ScalePrompt", "ScalePrompt"] })).toBe("\u9707\u5EA6\u901F\u5831");
  });
  it("labels every other domestic stage as hypocentre/intensity information", () => {
    expect(quakeKindLabel({ foreign: false, issueType: "ScaleAndDestination" })).toBe(
      "\u9707\u6E90\u30FB\u9707\u5EA6\u60C5\u5831",
    );
    expect(quakeKindLabel({ foreign: false, issueType: "DetailScale" })).toBe(
      "\u9707\u6E90\u30FB\u9707\u5EA6\u60C5\u5831",
    );
    expect(quakeKindLabel({ foreign: false, issueType: "Destination" })).toBe(
      "\u9707\u6E90\u30FB\u9707\u5EA6\u60C5\u5831",
    );
    expect(quakeKindLabel({ foreign: false, issueType: "" })).toBe("\u9707\u6E90\u30FB\u9707\u5EA6\u60C5\u5831");
    expect(quakeKindLabel({ foreign: false })).toBe("\u9707\u6E90\u30FB\u9707\u5EA6\u60C5\u5831");
    expect(quakeKindLabel({})).toBe("\u9707\u6E90\u30FB\u9707\u5EA6\u60C5\u5831");
  });
  it("treats a merged group as its most advanced stage", () => {
    expect(quakeKindLabel({ foreign: false, types: ["ScalePrompt", "DetailScale"] })).toBe(
      "\u9707\u6E90\u30FB\u9707\u5EA6\u60C5\u5831",
    );
    expect(quakeKindLabel({ foreign: false, types: ["ScalePrompt", "ScaleAndDestination"] })).toBe(
      "\u9707\u6E90\u30FB\u9707\u5EA6\u60C5\u5831",
    );
    expect(quakeKindLabel({ foreign: false, types: [] })).toBe("\u9707\u6E90\u30FB\u9707\u5EA6\u60C5\u5831");
  });
});
describe("GRADE_LABELS", () => {
  it("covers every tsunami grade the hub can emit", () => {
    const HUB_TSUNAMI_GRADES = ["MajorWarning", "Warning", "Watch", "Forecast"];
    for (const grade of HUB_TSUNAMI_GRADES) {
      expect(GRADE_LABELS[grade], grade).toBeTruthy();
    }
    expect(GRADE_LABELS["Unknown"]).toBeUndefined();
  });
  it("labels Forecast as \u6D25\u6CE2\u4E88\u5831", () => {
    expect(GRADE_LABELS["Forecast"]).toBe("\u6D25\u6CE2\u4E88\u5831");
  });
});
describe("tsunamiDisplayGrade / tsunamiGradeLabel", () => {
  const area = (grade, extra = {}) => ({
    name: "\u533A\u57DF",
    grade,
    maxHeightValue: extra.maxHeightValue ?? null,
    cancelled: extra.cancelled ?? false,
  });
  it("uses a known event grade as-is", () => {
    expect(tsunamiDisplayGrade("Warning", [area("Forecast")])).toBe("Warning");
    expect(tsunamiGradeLabel("Warning", [area("Forecast")])).toBe("\u6D25\u6CE2\u8B66\u5831");
  });
  it("derives \u6D25\u6CE2\u4E88\u5831 for a forecast-only announcement (event grade Unknown)", () => {
    const areas = Array.from({ length: 31 }, () => area("Forecast", { maxHeightValue: 0.2 }));
    expect(tsunamiDisplayGrade("Unknown", areas)).toBe("Forecast");
    expect(tsunamiGradeLabel("Unknown", areas)).toBe("\u6D25\u6CE2\u4E88\u5831");
  });
  it("derives the highest-ranked area grade on mixed areas", () => {
    const areas = [area("Forecast"), area("Watch"), area("Forecast")];
    expect(tsunamiDisplayGrade("Unknown", areas)).toBe("Watch");
    expect(tsunamiGradeLabel("Unknown", areas)).toBe("\u6D25\u6CE2\u6CE8\u610F\u5831");
    expect(tsunamiDisplayGrade(void 0, areas)).toBe("Watch");
    expect(tsunamiDisplayGrade("Garbage", areas)).toBe("Watch");
  });
  it("ignores cancelled areas when deriving", () => {
    const areas = [area("Warning", { cancelled: true }), area("Forecast")];
    expect(tsunamiDisplayGrade("Unknown", areas)).toBe("Forecast");
  });
  it("returns null when nothing can be derived (callers fall back to \u6D25\u6CE2\u60C5\u5831)", () => {
    expect(tsunamiDisplayGrade("Unknown", [])).toBeNull();
    expect(tsunamiGradeLabel("Unknown", [])).toBeNull();
    expect(tsunamiDisplayGrade(null, [area("Garbage")])).toBeNull();
  });
});
describe("strongestTsunamiArea", () => {
  const area = (name, grade, maxHeightValue, cancelled = false) => ({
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
    const areas = Array.from({ length: 31 }, (_, i) => area(`\u533A\u57DF${i}`, "Forecast", 0.2));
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
  const NOW = /* @__PURE__ */ new Date("2026-11-30T12:00:00+09:00").getTime();
  const w = (reportDatetime, updatedAt = null) => ({ reportDatetime, updatedAt });
  it("flags the frozen pre-migration snapshot as stale", () => {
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
    expect(numOrNull(void 0)).toBeNull();
    expect(numOrNull(NaN)).toBeNull();
  });
});
describe("haversineKm", () => {
  it("measures Tokyo\u2013Osaka at roughly 400 km", () => {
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
    expect(d.getTime()).toBe(Date.UTC(2026, 10, 22, 1, 0, 0));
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
    const fresh = radarFreshness(new Date(now - 10 * 6e4), now);
    expect(fresh.ageMin).toBe(10);
    expect(fresh.stale).toBe(false);
    const stale = radarFreshness(new Date(now - 30 * 6e4), now);
    expect(stale.stale).toBe(true);
    expect(radarFreshness(null, now).text).toBe("");
  });
});
describe("cappedItems (\u5224\u65AD\u8A18\u9332 #22)", () => {
  const items = [1, 2, 3, 4, 5, 6, 7];
  it("shows everything when no limit is set (alert-grade sections)", () => {
    expect(cappedItems(items, void 0, false)).toEqual({ shown: items, hiddenCount: 0 });
    expect(cappedItems(items, void 0, true)).toEqual({ shown: items, hiddenCount: 0 });
  });
  it("shows everything when the list fits the limit", () => {
    expect(cappedItems(items, 7, false)).toEqual({ shown: items, hiddenCount: 0 });
    expect(cappedItems(items, 20, false)).toEqual({ shown: items, hiddenCount: 0 });
  });
  it("caps a collapsed bulk section to the newest items and counts the hidden rest", () => {
    expect(cappedItems(items, 5, false)).toEqual({ shown: [1, 2, 3, 4, 5], hiddenCount: 2 });
    expect(cappedItems(items, 20, false)).toEqual({ shown: items, hiddenCount: 0 });
  });
  it("caps the 20-item group (power-outage / telecom / lightning / dam discharge) at 20", () => {
    const many = Array.from({ length: 25 }, (_, i) => i + 1);
    expect(cappedItems(many, 20, false)).toEqual({ shown: many.slice(0, 20), hiddenCount: 5 });
    expect(cappedItems(many, 20, true)).toEqual({ shown: many, hiddenCount: 0 });
  });
  it("expanding reveals the full list", () => {
    expect(cappedItems(items, 5, true)).toEqual({ shown: items, hiddenCount: 0 });
  });
});
describe("formatTemp / formatRound", () => {
  it("renders one decimal for temperatures and \u2014 for missing", () => {
    expect(formatTemp(21.26)).toBe("21.3\xB0");
    expect(formatTemp(null)).toBe("\u2014");
    expect(formatRound(3.6)).toBe("4");
    expect(formatRound(void 0)).toBe("\u2014");
  });
});
