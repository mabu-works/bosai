/* Tests: lib/a2s.ts — config, URL building, converters, merging, store. */

import { beforeEach, describe, expect, it } from "vitest";
import {
  A2S_CONNECTED_WINDOW_MS,
  a2sConnectionState,
  a2sDataUpdatedAt,
  a2sEventsUrl,
  a2sEewToValue,
  a2sLastOkAt,
  a2sQuakeToRecord,
  a2sStreamUrl,
  a2sTsunamiToValue,
  a2sWarningToValue,
  activeWarnings,
  applyA2sEvent,
  currentEew,
  deriveA2sConnectionState,
  fetchA2sStatus,
  loadA2sConfig,
  mergeEewValue,
  mergeQuakeRecords,
  mergeTsunamiValue,
  mergedQuakeList,
  parseA2sConfig,
  refreshA2sEvents,
  refreshA2sWaterEvents,
  resetA2sStore,
  riverRecordCount,
  withinQuakeWindow,
  type PowerOutageValue,
} from "@/lib/a2s";
import { parseJstTime, TSUNAMI_LABELS } from "@/lib/core";
import { powerOutageItem } from "@/lib/kind-labels";

describe("parseA2sConfig / URLs", () => {
  it("enables same-origin paths and trims trailing slashes", () => {
    expect(parseA2sConfig("/api/a2s")).toEqual({ enabled: true, baseUrl: "/api/a2s" });
    expect(parseA2sConfig("/api/a2s/")).toEqual({ enabled: true, baseUrl: "/api/a2s" });
  });
  it("enables http(s) URLs and disables everything else", () => {
    expect(parseA2sConfig("https://example.com/a2s").enabled).toBe(true);
    expect(parseA2sConfig("ftp://example.com").enabled).toBe(false);
    expect(parseA2sConfig("javascript:alert(1)").enabled).toBe(false);
    expect(parseA2sConfig("")).toEqual({ enabled: false, baseUrl: "" });
    expect(parseA2sConfig(null)).toEqual({ enabled: false, baseUrl: "" });
  });
  it("loads the default same-origin proxy config", () => {
    expect(loadA2sConfig()).toEqual({ enabled: true, baseUrl: "/api/a2s" });
  });
  it("builds event URLs with limit, kind and since", () => {
    const cfg = parseA2sConfig("/api/a2s");
    expect(a2sEventsUrl(cfg)).toBe("/api/a2s/events?limit=50");
    expect(a2sEventsUrl(cfg, "2026-11-28T00:00:00.000Z", { kind: "quake", limit: 100 })).toBe(
      "/api/a2s/events?limit=100&kind=quake&since=2026-11-28T00%3A00%3A00.000Z"
    );
    expect(a2sEventsUrl(cfg, null, { limit: 0 })).toBe("/api/a2s/events?limit=50");
    expect(a2sStreamUrl(cfg)).toBe("/api/a2s/stream");
  });
});

const quakeEvent = (over: Record<string, unknown> = {}) => ({
  kind: "quake",
  key: "551:2026/11/28 07:05:00",
  updatedAt: "2026-11-28T07:06:00.000Z",
  telegramId: "20261128070500",
  time: "2026/11/28 07:05:00",
  announcedTime: "2026/11/28 07:06:00",
  issueType: "ScalePrompt",
  hypocenter: "宮城県沖",
  magnitude: 5.1,
  depthKm: 40,
  maxScale: 40,
  tsunamiKind: "None",
  lat: 38.3,
  lon: 141.7,
  points: [
    { pref: "宮城県", name: "仙台宮城野区五輪", isArea: false, scale: 40 },
    { pref: "宮城県", name: "宮城県北部", isArea: true, scale: 40 },
  ],
  prefScales: [],
  ...over,
});

describe("a2sQuakeToRecord", () => {
  it("converts points (name → addr) and scalars", () => {
    const rec = a2sQuakeToRecord(quakeEvent());
    expect(rec).not.toBeNull();
    expect(rec!.id).toBe("20261128070500");
    expect(rec!.points[0]).toEqual({ pref: "宮城県", addr: "仙台宮城野区五輪", isArea: false, scale: 40 });
    expect(rec!.typeRank).toBe(1);
    expect(rec!.hypocenter).toBe("宮城県沖");
  });
  it("treats a 不明 hypocenter as absent", () => {
    const rec = a2sQuakeToRecord(quakeEvent({ hypocenter: "不明" }));
    expect(rec!.hypocenter).toBeNull();
  });
  it("falls back to prefScales as area points when no points exist", () => {
    const rec = a2sQuakeToRecord(quakeEvent({ points: [], prefScales: [{ pref: "宮城県", scale: 30 }] }));
    expect(rec!.points).toEqual([{ pref: "宮城県", addr: "宮城県", isArea: true, scale: 30 }]);
  });
  it("rejects other kinds and invalid shapes", () => {
    expect(a2sQuakeToRecord({ kind: "eew", key: "x" })).toBeNull();
    expect(a2sQuakeToRecord(null)).toBeNull();
    expect(a2sQuakeToRecord({ kind: "quake" })).toBeNull();
  });
  it("drops out-of-range coordinates and negative magnitude/depth", () => {
    const rec = a2sQuakeToRecord(quakeEvent({ lat: 123, lon: 999, magnitude: -1, depthKm: -5 }));
    expect(rec!.lat).toBeNull();
    expect(rec!.lon).toBeNull();
    expect(rec!.magnitude).toBeNull();
    expect(rec!.depthKm).toBeNull();
  });
});

describe("quake observed LPGM (lg)", () => {
  const lgBlock = {
    maxLgInt: 3,
    category: 2,
    areas: [{ pref: "宮城県", name: "宮城県北部", maxLgInt: 3 }],
    stations: [{ name: "仙台宮城野区五輪", lgInt: 3 }],
  };
  it("converts the lg block, dropping malformed rows", () => {
    const rec = a2sQuakeToRecord(quakeEvent({ lg: lgBlock }))!;
    expect(rec.lg).toEqual(lgBlock);
    const messy = a2sQuakeToRecord(
      quakeEvent({ lg: { maxLgInt: 2, category: null, areas: [{ pref: "x", name: "", maxLgInt: 2 }], stations: "nope" } })
    )!;
    expect(messy.lg).toEqual({ maxLgInt: 2, category: null, areas: [], stations: [] });
  });
  it("treats a missing or maximum-less lg block as no LPGM report", () => {
    expect(a2sQuakeToRecord(quakeEvent())!.lg).toBeNull();
    expect(a2sQuakeToRecord(quakeEvent({ lg: null }))!.lg).toBeNull();
    expect(a2sQuakeToRecord(quakeEvent({ lg: { areas: [] } }))!.lg).toBeNull();
  });
  it("keeps the LPGM block sticky across merges (a later report without it does not erase it)", () => {
    const withLg = a2sQuakeToRecord(quakeEvent({ lg: lgBlock }))!;
    const withoutLg = a2sQuakeToRecord(
      quakeEvent({ telegramId: "20261128070501", issueType: "DetailScale", announcedTime: "2026/11/28 07:08:00" })
    )!;
    const merged = mergeQuakeRecords([withLg, withoutLg]);
    expect(merged).toHaveLength(1);
    expect(merged[0].lg?.maxLgInt).toBe(3);
    expect(mergeQuakeRecords([withoutLg])[0].lg).toBeNull();
  });
});

describe("mergeQuakeRecords", () => {
  it("merges telegrams of one quake, unioning points at max scale", () => {
    const prompt = a2sQuakeToRecord(quakeEvent())!;
    const detail = a2sQuakeToRecord(
      quakeEvent({
        telegramId: "20261128070501",
        issueType: "DetailScale",
        points: [
          { pref: "宮城県", name: "仙台宮城野区五輪", isArea: false, scale: 45 },
          { pref: "岩手県", name: "盛岡市薮川", isArea: false, scale: 30 },
        ],
      })
    )!;
    const merged = mergeQuakeRecords([prompt, detail]);
    expect(merged).toHaveLength(1);
    expect(merged[0].hasDetail).toBe(true);
    expect(merged[0].points.find((p) => p.addr === "仙台宮城野区五輪")?.scale).toBe(45);
    expect(merged[0].points.some((p) => p.addr === "盛岡市薮川")).toBe(true);
    expect(merged[0].ids).toContain("20261128070501");
  });
  it("joins an unnamed report into the single named group at the same time", () => {
    const named = a2sQuakeToRecord(quakeEvent())!;
    const unnamed = a2sQuakeToRecord(quakeEvent({ telegramId: "x2", hypocenter: "不明", lat: null, lon: null }))!;
    const merged = mergeQuakeRecords([named, unnamed]);
    expect(merged).toHaveLength(1);
    expect(merged[0].hypocenter).toBe("宮城県沖");
  });
  it("fuses same-time groups whose hypocentres are within 30 km", () => {
    const a = a2sQuakeToRecord(quakeEvent({ telegramId: "a", hypocenter: "宮城県沖" }))!;
    const b = a2sQuakeToRecord(
      quakeEvent({ telegramId: "b", hypocenter: "宮城県中部", lat: 38.35, lon: 141.75 })
    )!;
    expect(mergeQuakeRecords([a, b])).toHaveLength(1);
  });
  it("keeps distant same-time groups separate", () => {
    const a = a2sQuakeToRecord(quakeEvent({ telegramId: "a" }))!;
    const b = a2sQuakeToRecord(
      quakeEvent({ telegramId: "b", hypocenter: "北海道西方沖", lat: 43.0, lon: 141.0 })
    )!;
    expect(mergeQuakeRecords([a, b])).toHaveLength(2);
  });
  it("carries the announcement time (announcedTime) into the merged record", () => {
    const rec = a2sQuakeToRecord(quakeEvent())!;
    const merged = mergeQuakeRecords([rec]);
    expect(merged[0].issueTime).toBe("2026/11/28 07:06:00");
  });
  it("keeps a foreign quake's shape: no points, Checking tsunami with its comment", () => {
    // 📌 The 2026-11-30 Aleutian Islands event as delivered by A2S:
    // maxScale -1 (no domestic observations), depth unknown, and the
    // tsunami state is the "Checking" kind plus a PTWC comment — the
    // detail page needs all of these to survive conversion and merging.
    const rec = a2sQuakeToRecord(
      quakeEvent({
        key: "551:2026/11/30 12:08:00|@51.6,177.0",
        telegramId: "6b0ceea671973906912546c4",
        time: "2026/11/30 12:08:00",
        announcedTime: "2026/11/30 12:33:57",
        issueType: "Foreign",
        hypocenter: "アリューシャン列島ラット諸島",
        magnitude: 7.5,
        depthKm: null,
        maxScale: -1,
        tsunamiKind: "Checking",
        tsunamiText: "ＰＴＷＣでは３０日１２時１５分に津波情報を発表しています。",
        foreign: true,
        lat: 51.6,
        lon: 177.0,
        points: [],
        prefScales: [],
      })
    )!;
    expect(rec.foreign).toBe(true);
    expect(rec.depthKm).toBeNull();
    const merged = mergeQuakeRecords([rec]);
    expect(merged).toHaveLength(1);
    expect(merged[0].foreign).toBe(true);
    expect(merged[0].maxScale).toBe(-1);
    expect(merged[0].points).toEqual([]);
    expect(merged[0].lat).toBe(51.6);
    expect(merged[0].lon).toBe(177.0);
    expect(merged[0].issueTime).toBe("2026/11/30 12:33:57");
    expect(merged[0].tsunamiKind).toBe("Checking");
    expect(merged[0].tsunamiText).toBe("ＰＴＷＣでは３０日１２時１５分に津波情報を発表しています。");
  });
  it("shows the tsunami label line once the follow-up settles as NonEffective", () => {
    // 📌 The same Aleutian event after the 12:54 follow-up: the hub
    // moved tsunamiKind from "Checking" to "NonEffective". The
    // determined value must win the merge, and the detail page's
    // label lookup (TSUNAMI_LABELS[record.tsunamiKind] in
    // QuakeDetail) must yield the line it renders — while
    // NonEffective was missing from the table, that lookup came
    // back empty and the tsunami line silently disappeared,
    // leaving only the PTWC comment.
    const shape = {
      key: "551:2026/11/30 12:08:00|@51.6,177.0",
      time: "2026/11/30 12:08:00",
      issueType: "Foreign",
      hypocenter: "アリューシャン列島ラット諸島",
      magnitude: 7.5,
      depthKm: null,
      maxScale: -1,
      tsunamiText: "ＰＴＷＣでは３０日１２時１５分に津波情報を発表しています。",
      foreign: true,
      lat: 51.6,
      lon: 177.0,
      points: [],
      prefScales: [],
    };
    const first = a2sQuakeToRecord(
      quakeEvent({
        ...shape,
        telegramId: "6b0ceea671973906912546c4",
        announcedTime: "2026/11/30 12:33:57",
        tsunamiKind: "Checking",
      })
    )!;
    const followUp = a2sQuakeToRecord(
      quakeEvent({
        ...shape,
        telegramId: "6b0ceea671973906912546c5",
        announcedTime: "2026/11/30 12:54:00",
        tsunamiKind: "NonEffective",
      })
    )!;
    const merged = mergeQuakeRecords([first, followUp]);
    expect(merged).toHaveLength(1);
    expect(merged[0].tsunamiKind).toBe("NonEffective");
    expect(TSUNAMI_LABELS[merged[0].tsunamiKind]).toBe(
      "若干の海面変動が予想されますが、津波被害の心配はありません"
    );
  });
});

const eewEvent = (over: Record<string, unknown> = {}) => ({
  kind: "eew",
  key: "eew:1",
  updatedAt: "2026-11-28T07:05:10.000Z",
  originTime: "2026/11/28 07:05:00",
  time: "2026/11/28 07:05:08",
  cancel: false,
  isFinal: false,
  isWarn: false,
  serial: 1,
  hypocenter: "宮城県沖",
  estScale: 45,
  depthKm: 30,
  estMagnitude: 6.0,
  lat: 38.3,
  lon: 141.7,
  areaScales: [{ pref: "宮城県", name: "宮城県北部", scale: 45, scaleTo: 45 }],
  areaArrivals: [{ pref: "宮城県", arrivalTime: "2026/11/28 07:06:00" }],
  ...over,
});

describe("a2sEewToValue / mergeEewValue", () => {
  it("converts areas and slices arrival times to HH:MM", () => {
    const v = a2sEewToValue(eewEvent());
    expect(v).not.toBeNull();
    expect(v!.areas[0]).toEqual({ pref: "宮城県", name: "宮城県北部", scale: 45, scaleTo: 45, lgFrom: null, lgTo: null, arrival: "07:06" });
    expect(v!.estScale).toBe(45);
    expect(v!.lgForecast).toBeNull();
    expect(v!.key).not.toContain("-cancel");
  });
  it("carries the predicted LPGM forecast as plain class integers (not scale codes)", () => {
    const v = a2sEewToValue(
      eewEvent({
        lgForecast: { from: 2, to: 3 },
        areaScales: [{ pref: "宮城県", name: "宮城県北部", scale: 45, scaleTo: 45, lgFrom: 2, lgTo: 3 }],
      })
    );
    expect(v!.lgForecast).toEqual({ from: 2, to: 3 });
    expect(v!.areas[0].lgFrom).toBe(2);
    expect(v!.areas[0].lgTo).toBe(3);
    // A forecast block without a numeric `from` is not a forecast.
    expect(a2sEewToValue(eewEvent({ lgForecast: { from: null, to: null } }))!.lgForecast).toBeNull();
    expect(a2sEewToValue(eewEvent({ lgForecast: null }))!.lgForecast).toBeNull();
  });
  it("gives cancellations their own identity key", () => {
    const v = a2sEewToValue(eewEvent({ cancel: true }));
    expect(v!.key).toContain("-cancel");
  });
  it("newer issue wins; older never rewinds", () => {
    const older = a2sEewToValue(eewEvent())!;
    const newer = a2sEewToValue(eewEvent({ time: "2026/11/28 07:05:20", serial: 2 }))!;
    expect(mergeEewValue(older, newer)).toBe(newer);
    expect(mergeEewValue(newer, older)).toBe(newer);
  });
  it("at the same instant a forecast→warning upgrade wins", () => {
    const forecast = a2sEewToValue(eewEvent({ isWarn: false }))!;
    const warning = a2sEewToValue(eewEvent({ isWarn: true }))!;
    expect(mergeEewValue(forecast, warning)).toBe(warning);
    expect(mergeEewValue(warning, forecast)).toBe(warning);
  });
});

describe("a2sTsunamiToValue / mergeTsunamiValue", () => {
  const tsunamiEvent = (over: Record<string, unknown> = {}) => ({
    kind: "tsunami",
    key: "tsunami:1",
    updatedAt: "2026-11-28T07:10:00.000Z",
    time: "2026/11/28 07:10:00",
    cancelled: false,
    grade: "Warning",
    areas: [{ name: "宮城県沿岸", grade: "Warning", maxHeightLabel: "3m", maxHeightValue: 3, arrivalLabel: "2026/11/28 07:40:00" }],
    ...over,
  });
  it("converts areas and slices arrival labels", () => {
    const v = a2sTsunamiToValue(tsunamiEvent());
    expect(v!.grade).toBe("Warning");
    expect(v!.areas[0].arrival).toBe("07:40");
    expect(v!.areas[0].maxHeight).toBe("3m");
  });
  it("normalizes a full-width JMA height label to half-width", () => {
    const v = a2sTsunamiToValue(
      tsunamiEvent({
        areas: [{ name: "北海道太平洋沿岸東部", grade: "Forecast", maxHeightLabel: "０．２ｍ未満", maxHeightValue: 0.2, arrivalLabel: null }],
      }),
    );
    expect(v!.areas[0].maxHeight).toBe("0.2m未満");
  });
  it("recomputes an out-of-rank event grade from the areas", () => {
    const v = a2sTsunamiToValue(tsunamiEvent({ grade: "SomethingElse" }));
    expect(v!.grade).toBe("Warning");
  });
  it("keeps a valid event grade", () => {
    const v = a2sTsunamiToValue(tsunamiEvent({ grade: "Watch", areas: [{ name: "x", grade: "Warning" }] }));
    expect(v!.grade).toBe("Watch");
  });
  it("carries tsunami observations: station, height label, HH:MM time, offshore flag", () => {
    const v = a2sTsunamiToValue(
      tsunamiEvent({
        observations: [
          { station: "石巻", observedAt: "2026/11/28 07:35:00", height: 0.4, heightLabel: "０．４ｍ", offshore: false },
          { station: "宮城沖GPS波浪計", observedAt: "2026/11/28 07:30:00", height: null, heightLabel: "微弱", offshore: true },
          { station: "", observedAt: "2026/11/28 07:31:00", height: 0.1, heightLabel: "0.1m", offshore: false },
        ],
      })
    );
    expect(v!.observations).toHaveLength(2);
    expect(v!.observations[0]).toEqual({ station: "石巻", observedAt: "07:35", height: 0.4, heightLabel: "0.4m", offshore: false });
    expect(v!.observations[1].offshore).toBe(true);
    expect(v!.observations[1].height).toBeNull();
    expect(a2sTsunamiToValue(tsunamiEvent())!.observations).toEqual([]);
  });
  it("newer tsunami wins, ties keep current", () => {
    const a = a2sTsunamiToValue(tsunamiEvent())!;
    const b = a2sTsunamiToValue(tsunamiEvent({ time: "2026/11/28 07:20:00" }))!;
    expect(mergeTsunamiValue(a, b)).toBe(b);
    expect(mergeTsunamiValue(b, a)).toBe(b);
    expect(mergeTsunamiValue(a, a)).toBe(a);
  });
});

describe("event store", () => {
  beforeEach(() => resetA2sStore());
  it("dedupes by key + updatedAt", () => {
    const ev = quakeEvent();
    expect(applyA2sEvent(ev)).toBe("applied");
    expect(applyA2sEvent(ev)).toBe("duplicate");
    expect(applyA2sEvent(quakeEvent({ updatedAt: "2026-11-28T07:07:00.000Z" }))).toBe("applied");
  });
  const warnEvent = (over: Record<string, unknown> = {}) => ({
    kind: "warning",
    key: "warning:430000:430030",
    updatedAt: "2026-11-28T07:00:00.000Z",
    prefName: "宮城県",
    areaName: "東部",
    headline: "大雨警報",
    maxSeverity: 3,
    released: false,
    warnings: [{ code: "03", name: "大雨警報", status: "発表", severity: 3 }],
    ...over,
  });
  it("dedupes by stable id even when a hub merge changes the key (判断記録 #23)", () => {
    expect(applyA2sEvent(quakeEvent({ id: "quake:stable-1" }))).toBe("applied");
    // Same id + same updatedAt under a replaced key (the hub merged
    // two source events and the survivor kept its id but not its
    // key): a duplicate, not a second display.
    expect(applyA2sEvent(quakeEvent({ id: "quake:stable-1", key: "551:2026/11/28 07:05:00|@38.3,141.7" }))).toBe(
      "duplicate"
    );
    expect(mergedQuakeList(10)).toHaveLength(1);
  });
  it("applies a newer revision under a changed key and replaces the old entry (判断記録 #23)", () => {
    expect(applyA2sEvent(warnEvent({ id: "warning:stable-1" }))).toBe("applied");
    expect(activeWarnings()).toHaveLength(1);
    const revised = warnEvent({
      id: "warning:stable-1",
      key: "warning:430000:430031",
      updatedAt: "2026-11-28T08:00:00.000Z",
      headline: "洪水警報",
    });
    expect(applyA2sEvent(revised)).toBe("applied");
    // The old key's entry was replaced, not kept alongside: still
    // one warning, carrying the revision's headline.
    expect(activeWarnings()).toHaveLength(1);
    expect(activeWarnings()[0].headline).toBe("洪水警報");
    expect(applyA2sEvent(revised)).toBe("duplicate");
  });
  it("treats a stale revision (same id, older updatedAt) as a duplicate (判断記録 #23)", () => {
    expect(applyA2sEvent(warnEvent({ id: "warning:stable-2", updatedAt: "2026-11-28T08:00:00.000Z" }))).toBe("applied");
    expect(applyA2sEvent(warnEvent({ id: "warning:stable-2", updatedAt: "2026-11-28T07:00:00.000Z" }))).toBe(
      "duplicate"
    );
    expect(activeWarnings()).toHaveLength(1);
  });
  it("keeps the legacy key + updatedAt identity for events without an id (判断記録 #23)", () => {
    const ev = warnEvent();
    expect(applyA2sEvent(ev)).toBe("applied");
    expect(applyA2sEvent(ev)).toBe("duplicate");
    // Without an id the key IS the identity: the same updatedAt
    // under a different key is a different event.
    expect(applyA2sEvent(warnEvent({ key: "warning:430000:430099" }))).toBe("applied");
    expect(activeWarnings()).toHaveLength(2);
  });
  it("adopts the stable id of an event first applied without one (判断記録 #23)", () => {
    expect(applyA2sEvent(warnEvent())).toBe("applied");
    expect(applyA2sEvent(warnEvent({ id: "warning:stable-3" }))).toBe("duplicate");
    // After adoption the id governs: a key change at the same
    // updatedAt is a duplicate too.
    expect(applyA2sEvent(warnEvent({ id: "warning:stable-3", key: "warning:430000:430077" }))).toBe("duplicate");
    expect(activeWarnings()).toHaveLength(1);
  });
  it("rejects invalid events", () => {
    expect(applyA2sEvent({ kind: "quake" })).toBe("invalid");
    expect(applyA2sEvent(null)).toBe("invalid");
  });
  it("a warning release removes the warning from the active set", () => {
    const warn = {
      kind: "warning",
      key: "warning:宮城県",
      updatedAt: "2026-11-28T07:00:00.000Z",
      prefName: "宮城県",
      areaName: "東部",
      headline: "大雨警報",
      maxSeverity: 3,
      released: false,
      warnings: [{ code: "03", name: "大雨警報", status: "発表", severity: 3 }],
    };
    expect(applyA2sEvent(warn)).toBe("applied");
    expect(activeWarnings()).toHaveLength(1);
    expect(a2sWarningToValue(warn)?.warnings[0].name).toBe("大雨警報");
    expect(applyA2sEvent({ ...warn, updatedAt: "2026-11-28T08:00:00.000Z", released: true })).toBe("applied");
    expect(activeWarnings()).toHaveLength(0);
  });
  it("keeps the latest EEW in the store", () => {
    applyA2sEvent(eewEvent());
    expect(currentEew()?.serial).toBe(1);
    applyA2sEvent(eewEvent({ updatedAt: "2026-11-28T07:05:30.000Z", time: "2026/11/28 07:05:25", serial: 2 }));
    expect(currentEew()?.serial).toBe(2);
  });
});

describe("connection health (判断記録 #21)", () => {
  const now = 1_700_000_000_000;
  it("an open stream is connected regardless of the last REST success", () => {
    expect(deriveA2sConnectionState("open", null, now)).toBe("connected");
    expect(deriveA2sConnectionState("open", now - A2S_CONNECTED_WINDOW_MS * 10, now)).toBe("connected");
  });
  it("a recent successful contact is connected even with the stream down", () => {
    expect(deriveA2sConnectionState("closed", now - 1_000, now)).toBe("connected");
    expect(deriveA2sConnectionState("connecting", now - A2S_CONNECTED_WINDOW_MS, now)).toBe("connected");
  });
  it("a connecting stream without a fresh success is reconnecting", () => {
    expect(deriveA2sConnectionState("connecting", null, now)).toBe("reconnecting");
    expect(deriveA2sConnectionState("connecting", now - A2S_CONNECTED_WINDOW_MS - 1, now)).toBe("reconnecting");
  });
  it("a closed stream with only stale successes is disconnected", () => {
    expect(deriveA2sConnectionState("closed", null, now)).toBe("disconnected");
    expect(deriveA2sConnectionState("closed", now - A2S_CONNECTED_WINDOW_MS - 1, now)).toBe("disconnected");
  });
  it("idle (never started) is disconnected before any success, reconnecting after one", () => {
    expect(deriveA2sConnectionState("idle", null, now)).toBe("disconnected");
    expect(deriveA2sConnectionState("idle", now - A2S_CONNECTED_WINDOW_MS - 1, now)).toBe("reconnecting");
  });
  it("the live store starts with no contact and no data horizon", () => {
    resetA2sStore();
    expect(a2sLastOkAt()).toBeNull();
    expect(a2sDataUpdatedAt()).toBeNull();
    expect(a2sConnectionState()).toBe("disconnected");
  });
  it("applying an event advances the data horizon but not the contact time", () => {
    resetA2sStore();
    expect(applyA2sEvent(quakeEvent())).toBe("applied");
    expect(a2sDataUpdatedAt()).toBe("2026-11-28T07:06:00.000Z");
    expect(a2sLastOkAt()).toBeNull();
  });
});

const riverEvent = (over: Record<string, unknown> = {}) => ({
  kind: "river",
  key: "river:12345",
  updatedAt: "2026-11-28T07:06:00.000Z",
  stationCode: "12345",
  stationName: "テスト観測所",
  riverName: "テスト川",
  systemName: "テスト水系",
  metric: "level",
  value: 1.23,
  levelState: "通常",
  stateSeverity: 0,
  observedAt: "2026/11/28 07:00:00",
  thresholds: { standby: null, caution: null, refuge: null, danger: null, flood: null },
  ...over,
});

// 🌐 fetch stub in the kinds.test.ts style: records the requested
// URLs and serves a per-URL body.
function stubFetch(handler: (url: string) => unknown) {
  const original = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (url: unknown) => {
    const u = String(url);
    urls.push(u);
    const body = handler(u);
    return { ok: true, status: 200, json: async () => body };
  }) as unknown as typeof fetch;
  return { urls, restore: () => (globalThis.fetch = original) };
}

describe("REST refresh health + water seed (判断記録 #21)", () => {
  beforeEach(() => resetA2sStore());

  it("a successful events refresh records a contact; a failed one does not", async () => {
    const okStub = stubFetch(() => ({ events: [] }));
    try {
      expect(await refreshA2sEvents()).toBe(true);
      expect(a2sLastOkAt()).not.toBeNull();
    } finally {
      okStub.restore();
    }
    resetA2sStore();
    const original = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error("down");
    }) as unknown as typeof fetch;
    try {
      expect(await refreshA2sEvents()).toBe(false);
      expect(a2sLastOkAt()).toBeNull();
    } finally {
      globalThis.fetch = original;
    }
  });

  it("a successful status fetch records a contact and returns the payload", async () => {
    const stub = stubFetch(() => ({ ok: true, eewDelivery: true, counts: { river: 9053 } }));
    try {
      const status = await fetchA2sStatus();
      expect(status?.counts?.river).toBe(9053);
      expect(a2sLastOkAt()).not.toBeNull();
    } finally {
      stub.restore();
    }
  });

  it("the first water refresh seeds the full snapshot; later cycles use the window", async () => {
    const stub = stubFetch((url) => (url.includes("kind=river") ? { events: [riverEvent()] } : { events: [] }));
    try {
      expect(await refreshA2sWaterEvents()).toBe(true);
      expect(riverRecordCount()).toBe(1);
      expect(stub.urls.some((u) => u.includes("kind=river") && u.includes("limit=20000"))).toBe(true);
      expect(stub.urls.some((u) => u.includes("kind=dam") && u.includes("limit=20000"))).toBe(true);
      stub.urls.length = 0;
      expect(await refreshA2sWaterEvents()).toBe(true);
      expect(stub.urls.some((u) => u.includes("kind=river") && u.includes("limit=1000"))).toBe(true);
      expect(stub.urls.some((u) => u.includes("limit=20000"))).toBe(false);
    } finally {
      stub.restore();
    }
  });

  it("a failed seed is retried at seed size on the next cycle", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error("down");
    }) as unknown as typeof fetch;
    try {
      expect(await refreshA2sWaterEvents()).toBe(false);
    } finally {
      globalThis.fetch = original;
    }
    const stub = stubFetch(() => ({ events: [] }));
    try {
      expect(await refreshA2sWaterEvents()).toBe(true);
      expect(stub.urls.some((u) => u.includes("limit=20000"))).toBe(true);
    } finally {
      stub.restore();
    }
  });
});

describe("quake window (判断記録 #21)", () => {
  const nowMs = parseJstTime("2026/11/28 07:05:00")!.getTime();
  it("keeps quakes inside 72 hours and drops older ones", () => {
    expect(withinQuakeWindow({ time: "2026/11/28 07:05:00" }, nowMs)).toBe(true);
    expect(withinQuakeWindow({ time: "2026/11/25 07:05:01" }, nowMs)).toBe(true);
    expect(withinQuakeWindow({ time: "2026/11/25 07:04:59" }, nowMs)).toBe(false);
  });
  it("allows the 60-second future skew and keeps unparseable times", () => {
    expect(withinQuakeWindow({ time: "2026/11/28 07:05:30" }, nowMs)).toBe(true);
    expect(withinQuakeWindow({ time: "2026/11/28 07:07:00" }, nowMs)).toBe(false);
    expect(withinQuakeWindow({ time: "" }, nowMs)).toBe(true);
  });
});

describe("power-outage fallback unit (判断記録 #21)", () => {
  it("composes the household total with 戸 when the hub label is absent", () => {
    const v: PowerOutageValue = {
      key: "power-outage:test",
      utilityId: "tepco",
      utilityName: "東京電力パワーグリッド",
      prefCode: "12",
      prefName: "千葉県",
      status: "ongoing",
      municipalities: [],
      totalHouseholds: 1200,
      totalHouseholdsLabel: "",
      reportedAt: null,
      transition: null,
      sourceUrl: "",
      source: "tepco",
    };
    const item = powerOutageItem(v);
    expect(item.meta).toContain("停電戸数: 約1,200戸");
    expect(item.meta).not.toContain("軒");
  });
});
