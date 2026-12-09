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
  parseA2sConfig,
  refreshA2sEvents,
  refreshA2sWaterEvents,
  resetA2sStore,
  riverRecordCount,
  withinQuakeWindow,
} from "../js/lib/a2s.js";
import { parseJstTime, TSUNAMI_LABELS } from "../js/lib/core.js";
import { powerOutageItem } from "../js/lib/kind-labels.js";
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
      "/api/a2s/events?limit=100&kind=quake&since=2026-11-28T00%3A00%3A00.000Z",
    );
    expect(a2sEventsUrl(cfg, null, { limit: 0 })).toBe("/api/a2s/events?limit=50");
    expect(a2sStreamUrl(cfg)).toBe("/api/a2s/stream");
  });
});
const quakeEvent = (over = {}) => ({
  kind: "quake",
  key: "551:2026/11/28 07:05:00",
  updatedAt: "2026-11-28T07:06:00.000Z",
  telegramId: "20261128070500",
  time: "2026/11/28 07:05:00",
  announcedTime: "2026/11/28 07:06:00",
  issueType: "ScalePrompt",
  hypocenter: "\u5BAE\u57CE\u770C\u6C96",
  magnitude: 5.1,
  depthKm: 40,
  maxScale: 40,
  tsunamiKind: "None",
  lat: 38.3,
  lon: 141.7,
  points: [
    { pref: "\u5BAE\u57CE\u770C", name: "\u4ED9\u53F0\u5BAE\u57CE\u91CE\u533A\u4E94\u8F2A", isArea: false, scale: 40 },
    { pref: "\u5BAE\u57CE\u770C", name: "\u5BAE\u57CE\u770C\u5317\u90E8", isArea: true, scale: 40 },
  ],
  prefScales: [],
  ...over,
});
describe("a2sQuakeToRecord", () => {
  it("converts points (name \u2192 addr) and scalars", () => {
    const rec = a2sQuakeToRecord(quakeEvent());
    expect(rec).not.toBeNull();
    expect(rec.id).toBe("20261128070500");
    expect(rec.points[0]).toEqual({
      pref: "\u5BAE\u57CE\u770C",
      addr: "\u4ED9\u53F0\u5BAE\u57CE\u91CE\u533A\u4E94\u8F2A",
      isArea: false,
      scale: 40,
    });
    expect(rec.typeRank).toBe(1);
    expect(rec.hypocenter).toBe("\u5BAE\u57CE\u770C\u6C96");
  });
  it("treats a \u4E0D\u660E hypocenter as absent", () => {
    const rec = a2sQuakeToRecord(quakeEvent({ hypocenter: "\u4E0D\u660E" }));
    expect(rec.hypocenter).toBeNull();
  });
  it("falls back to prefScales as area points when no points exist", () => {
    const rec = a2sQuakeToRecord(quakeEvent({ points: [], prefScales: [{ pref: "\u5BAE\u57CE\u770C", scale: 30 }] }));
    expect(rec.points).toEqual([{ pref: "\u5BAE\u57CE\u770C", addr: "\u5BAE\u57CE\u770C", isArea: true, scale: 30 }]);
  });
  it("rejects other kinds and invalid shapes", () => {
    expect(a2sQuakeToRecord({ kind: "eew", key: "x" })).toBeNull();
    expect(a2sQuakeToRecord(null)).toBeNull();
    expect(a2sQuakeToRecord({ kind: "quake" })).toBeNull();
  });
  it("drops out-of-range coordinates and negative magnitude/depth", () => {
    const rec = a2sQuakeToRecord(quakeEvent({ lat: 123, lon: 999, magnitude: -1, depthKm: -5 }));
    expect(rec.lat).toBeNull();
    expect(rec.lon).toBeNull();
    expect(rec.magnitude).toBeNull();
    expect(rec.depthKm).toBeNull();
  });
});
describe("quake observed LPGM (lg)", () => {
  const lgBlock = {
    maxLgInt: 3,
    category: 2,
    areas: [{ pref: "\u5BAE\u57CE\u770C", name: "\u5BAE\u57CE\u770C\u5317\u90E8", maxLgInt: 3 }],
    stations: [{ name: "\u4ED9\u53F0\u5BAE\u57CE\u91CE\u533A\u4E94\u8F2A", lgInt: 3 }],
  };
  it("converts the lg block, dropping malformed rows", () => {
    const rec = a2sQuakeToRecord(quakeEvent({ lg: lgBlock }));
    expect(rec.lg).toEqual(lgBlock);
    const messy = a2sQuakeToRecord(
      quakeEvent({
        lg: { maxLgInt: 2, category: null, areas: [{ pref: "x", name: "", maxLgInt: 2 }], stations: "nope" },
      }),
    );
    expect(messy.lg).toEqual({ maxLgInt: 2, category: null, areas: [], stations: [] });
  });
  it("treats a missing or maximum-less lg block as no LPGM report", () => {
    expect(a2sQuakeToRecord(quakeEvent()).lg).toBeNull();
    expect(a2sQuakeToRecord(quakeEvent({ lg: null })).lg).toBeNull();
    expect(a2sQuakeToRecord(quakeEvent({ lg: { areas: [] } })).lg).toBeNull();
  });
  it("keeps the LPGM block sticky across merges (a later report without it does not erase it)", () => {
    const withLg = a2sQuakeToRecord(quakeEvent({ lg: lgBlock }));
    const withoutLg = a2sQuakeToRecord(
      quakeEvent({ telegramId: "20261128070501", issueType: "DetailScale", announcedTime: "2026/11/28 07:08:00" }),
    );
    const merged = mergeQuakeRecords([withLg, withoutLg]);
    expect(merged).toHaveLength(1);
    expect(merged[0].lg?.maxLgInt).toBe(3);
    expect(mergeQuakeRecords([withoutLg])[0].lg).toBeNull();
  });
});
describe("mergeQuakeRecords", () => {
  it("merges telegrams of one quake, unioning points at max scale", () => {
    const prompt = a2sQuakeToRecord(quakeEvent());
    const detail = a2sQuakeToRecord(
      quakeEvent({
        telegramId: "20261128070501",
        issueType: "DetailScale",
        points: [
          {
            pref: "\u5BAE\u57CE\u770C",
            name: "\u4ED9\u53F0\u5BAE\u57CE\u91CE\u533A\u4E94\u8F2A",
            isArea: false,
            scale: 45,
          },
          { pref: "\u5CA9\u624B\u770C", name: "\u76DB\u5CA1\u5E02\u85AE\u5DDD", isArea: false, scale: 30 },
        ],
      }),
    );
    const merged = mergeQuakeRecords([prompt, detail]);
    expect(merged).toHaveLength(1);
    expect(merged[0].hasDetail).toBe(true);
    expect(merged[0].points.find((p) => p.addr === "\u4ED9\u53F0\u5BAE\u57CE\u91CE\u533A\u4E94\u8F2A")?.scale).toBe(45);
    expect(merged[0].points.some((p) => p.addr === "\u76DB\u5CA1\u5E02\u85AE\u5DDD")).toBe(true);
    expect(merged[0].ids).toContain("20261128070501");
  });
  it("joins an unnamed report into the single named group at the same time", () => {
    const named = a2sQuakeToRecord(quakeEvent());
    const unnamed = a2sQuakeToRecord(
      quakeEvent({ telegramId: "x2", hypocenter: "\u4E0D\u660E", lat: null, lon: null }),
    );
    const merged = mergeQuakeRecords([named, unnamed]);
    expect(merged).toHaveLength(1);
    expect(merged[0].hypocenter).toBe("\u5BAE\u57CE\u770C\u6C96");
  });
  it("fuses same-time groups whose hypocentres are within 30 km", () => {
    const a = a2sQuakeToRecord(quakeEvent({ telegramId: "a", hypocenter: "\u5BAE\u57CE\u770C\u6C96" }));
    const b = a2sQuakeToRecord(
      quakeEvent({ telegramId: "b", hypocenter: "\u5BAE\u57CE\u770C\u4E2D\u90E8", lat: 38.35, lon: 141.75 }),
    );
    expect(mergeQuakeRecords([a, b])).toHaveLength(1);
  });
  it("keeps distant same-time groups separate", () => {
    const a = a2sQuakeToRecord(quakeEvent({ telegramId: "a" }));
    const b = a2sQuakeToRecord(
      quakeEvent({ telegramId: "b", hypocenter: "\u5317\u6D77\u9053\u897F\u65B9\u6C96", lat: 43, lon: 141 }),
    );
    expect(mergeQuakeRecords([a, b])).toHaveLength(2);
  });
  it("carries the announcement time (announcedTime) into the merged record", () => {
    const rec = a2sQuakeToRecord(quakeEvent());
    const merged = mergeQuakeRecords([rec]);
    expect(merged[0].issueTime).toBe("2026/11/28 07:06:00");
  });
  it("keeps a foreign quake's shape: no points, Checking tsunami with its comment", () => {
    const rec = a2sQuakeToRecord(
      quakeEvent({
        key: "551:2026/11/30 12:08:00|@51.6,177.0",
        telegramId: "6b0ceea671973906912546c4",
        time: "2026/11/30 12:08:00",
        announcedTime: "2026/11/30 12:33:57",
        issueType: "Foreign",
        hypocenter: "\u30A2\u30EA\u30E5\u30FC\u30B7\u30E3\u30F3\u5217\u5CF6\u30E9\u30C3\u30C8\u8AF8\u5CF6",
        magnitude: 7.5,
        depthKm: null,
        maxScale: -1,
        tsunamiKind: "Checking",
        tsunamiText:
          "\uFF30\uFF34\uFF37\uFF23\u3067\u306F\uFF13\uFF10\u65E5\uFF11\uFF12\u6642\uFF11\uFF15\u5206\u306B\u6D25\u6CE2\u60C5\u5831\u3092\u767A\u8868\u3057\u3066\u3044\u307E\u3059\u3002",
        foreign: true,
        lat: 51.6,
        lon: 177,
        points: [],
        prefScales: [],
      }),
    );
    expect(rec.foreign).toBe(true);
    expect(rec.depthKm).toBeNull();
    const merged = mergeQuakeRecords([rec]);
    expect(merged).toHaveLength(1);
    expect(merged[0].foreign).toBe(true);
    expect(merged[0].maxScale).toBe(-1);
    expect(merged[0].points).toEqual([]);
    expect(merged[0].lat).toBe(51.6);
    expect(merged[0].lon).toBe(177);
    expect(merged[0].issueTime).toBe("2026/11/30 12:33:57");
    expect(merged[0].tsunamiKind).toBe("Checking");
    expect(merged[0].tsunamiText).toBe(
      "\uFF30\uFF34\uFF37\uFF23\u3067\u306F\uFF13\uFF10\u65E5\uFF11\uFF12\u6642\uFF11\uFF15\u5206\u306B\u6D25\u6CE2\u60C5\u5831\u3092\u767A\u8868\u3057\u3066\u3044\u307E\u3059\u3002",
    );
  });
  it("shows the tsunami label line once the follow-up settles as NonEffective", () => {
    const shape = {
      key: "551:2026/11/30 12:08:00|@51.6,177.0",
      time: "2026/11/30 12:08:00",
      issueType: "Foreign",
      hypocenter: "\u30A2\u30EA\u30E5\u30FC\u30B7\u30E3\u30F3\u5217\u5CF6\u30E9\u30C3\u30C8\u8AF8\u5CF6",
      magnitude: 7.5,
      depthKm: null,
      maxScale: -1,
      tsunamiText:
        "\uFF30\uFF34\uFF37\uFF23\u3067\u306F\uFF13\uFF10\u65E5\uFF11\uFF12\u6642\uFF11\uFF15\u5206\u306B\u6D25\u6CE2\u60C5\u5831\u3092\u767A\u8868\u3057\u3066\u3044\u307E\u3059\u3002",
      foreign: true,
      lat: 51.6,
      lon: 177,
      points: [],
      prefScales: [],
    };
    const first = a2sQuakeToRecord(
      quakeEvent({
        ...shape,
        telegramId: "6b0ceea671973906912546c4",
        announcedTime: "2026/11/30 12:33:57",
        tsunamiKind: "Checking",
      }),
    );
    const followUp = a2sQuakeToRecord(
      quakeEvent({
        ...shape,
        telegramId: "6b0ceea671973906912546c5",
        announcedTime: "2026/11/30 12:54:00",
        tsunamiKind: "NonEffective",
      }),
    );
    const merged = mergeQuakeRecords([first, followUp]);
    expect(merged).toHaveLength(1);
    expect(merged[0].tsunamiKind).toBe("NonEffective");
    expect(TSUNAMI_LABELS[merged[0].tsunamiKind]).toBe(
      "\u82E5\u5E72\u306E\u6D77\u9762\u5909\u52D5\u304C\u4E88\u60F3\u3055\u308C\u307E\u3059\u304C\u3001\u6D25\u6CE2\u88AB\u5BB3\u306E\u5FC3\u914D\u306F\u3042\u308A\u307E\u305B\u3093",
    );
  });
});
const eewEvent = (over = {}) => ({
  kind: "eew",
  key: "eew:1",
  updatedAt: "2026-11-28T07:05:10.000Z",
  originTime: "2026/11/28 07:05:00",
  time: "2026/11/28 07:05:08",
  cancel: false,
  isFinal: false,
  isWarn: false,
  serial: 1,
  hypocenter: "\u5BAE\u57CE\u770C\u6C96",
  estScale: 45,
  depthKm: 30,
  estMagnitude: 6,
  lat: 38.3,
  lon: 141.7,
  areaScales: [{ pref: "\u5BAE\u57CE\u770C", name: "\u5BAE\u57CE\u770C\u5317\u90E8", scale: 45, scaleTo: 45 }],
  areaArrivals: [{ pref: "\u5BAE\u57CE\u770C", arrivalTime: "2026/11/28 07:06:00" }],
  ...over,
});
describe("a2sEewToValue / mergeEewValue", () => {
  it("converts areas and slices arrival times to HH:MM", () => {
    const v = a2sEewToValue(eewEvent());
    expect(v).not.toBeNull();
    expect(v.areas[0]).toEqual({
      pref: "\u5BAE\u57CE\u770C",
      name: "\u5BAE\u57CE\u770C\u5317\u90E8",
      scale: 45,
      scaleTo: 45,
      lgFrom: null,
      lgTo: null,
      arrival: "07:06",
    });
    expect(v.estScale).toBe(45);
    expect(v.lgForecast).toBeNull();
    expect(v.key).not.toContain("-cancel");
  });
  it("carries the predicted LPGM forecast as plain class integers (not scale codes)", () => {
    const v = a2sEewToValue(
      eewEvent({
        lgForecast: { from: 2, to: 3 },
        areaScales: [
          {
            pref: "\u5BAE\u57CE\u770C",
            name: "\u5BAE\u57CE\u770C\u5317\u90E8",
            scale: 45,
            scaleTo: 45,
            lgFrom: 2,
            lgTo: 3,
          },
        ],
      }),
    );
    expect(v.lgForecast).toEqual({ from: 2, to: 3 });
    expect(v.areas[0].lgFrom).toBe(2);
    expect(v.areas[0].lgTo).toBe(3);
    expect(a2sEewToValue(eewEvent({ lgForecast: { from: null, to: null } })).lgForecast).toBeNull();
    expect(a2sEewToValue(eewEvent({ lgForecast: null })).lgForecast).toBeNull();
  });
  it("gives cancellations their own identity key", () => {
    const v = a2sEewToValue(eewEvent({ cancel: true }));
    expect(v.key).toContain("-cancel");
  });
  it("newer issue wins; older never rewinds", () => {
    const older = a2sEewToValue(eewEvent());
    const newer = a2sEewToValue(eewEvent({ time: "2026/11/28 07:05:20", serial: 2 }));
    expect(mergeEewValue(older, newer)).toBe(newer);
    expect(mergeEewValue(newer, older)).toBe(newer);
  });
  it("at the same instant a forecast\u2192warning upgrade wins", () => {
    const forecast = a2sEewToValue(eewEvent({ isWarn: false }));
    const warning = a2sEewToValue(eewEvent({ isWarn: true }));
    expect(mergeEewValue(forecast, warning)).toBe(warning);
    expect(mergeEewValue(warning, forecast)).toBe(warning);
  });
});
describe("a2sTsunamiToValue / mergeTsunamiValue", () => {
  const tsunamiEvent = (over = {}) => ({
    kind: "tsunami",
    key: "tsunami:1",
    updatedAt: "2026-11-28T07:10:00.000Z",
    time: "2026/11/28 07:10:00",
    cancelled: false,
    grade: "Warning",
    areas: [
      {
        name: "\u5BAE\u57CE\u770C\u6CBF\u5CB8",
        grade: "Warning",
        maxHeightLabel: "3m",
        maxHeightValue: 3,
        arrivalLabel: "2026/11/28 07:40:00",
      },
    ],
    ...over,
  });
  it("converts areas and slices arrival labels", () => {
    const v = a2sTsunamiToValue(tsunamiEvent());
    expect(v.grade).toBe("Warning");
    expect(v.areas[0].arrival).toBe("07:40");
    expect(v.areas[0].maxHeight).toBe("3m");
  });
  it("normalizes a full-width JMA height label to half-width", () => {
    const v = a2sTsunamiToValue(
      tsunamiEvent({
        areas: [
          {
            name: "\u5317\u6D77\u9053\u592A\u5E73\u6D0B\u6CBF\u5CB8\u6771\u90E8",
            grade: "Forecast",
            maxHeightLabel: "\uFF10\uFF0E\uFF12\uFF4D\u672A\u6E80",
            maxHeightValue: 0.2,
            arrivalLabel: null,
          },
        ],
      }),
    );
    expect(v.areas[0].maxHeight).toBe("0.2m\u672A\u6E80");
  });
  it("recomputes an out-of-rank event grade from the areas", () => {
    const v = a2sTsunamiToValue(tsunamiEvent({ grade: "SomethingElse" }));
    expect(v.grade).toBe("Warning");
  });
  it("keeps a valid event grade", () => {
    const v = a2sTsunamiToValue(tsunamiEvent({ grade: "Watch", areas: [{ name: "x", grade: "Warning" }] }));
    expect(v.grade).toBe("Watch");
  });
  it("carries tsunami observations: station, height label, HH:MM time, offshore flag", () => {
    const v = a2sTsunamiToValue(
      tsunamiEvent({
        observations: [
          {
            station: "\u77F3\u5DFB",
            observedAt: "2026/11/28 07:35:00",
            height: 0.4,
            heightLabel: "\uFF10\uFF0E\uFF14\uFF4D",
            offshore: false,
          },
          {
            station: "\u5BAE\u57CE\u6C96GPS\u6CE2\u6D6A\u8A08",
            observedAt: "2026/11/28 07:30:00",
            height: null,
            heightLabel: "\u5FAE\u5F31",
            offshore: true,
          },
          { station: "", observedAt: "2026/11/28 07:31:00", height: 0.1, heightLabel: "0.1m", offshore: false },
        ],
      }),
    );
    expect(v.observations).toHaveLength(2);
    expect(v.observations[0]).toEqual({
      station: "\u77F3\u5DFB",
      observedAt: "07:35",
      height: 0.4,
      heightLabel: "0.4m",
      offshore: false,
    });
    expect(v.observations[1].offshore).toBe(true);
    expect(v.observations[1].height).toBeNull();
    expect(a2sTsunamiToValue(tsunamiEvent()).observations).toEqual([]);
  });
  it("newer tsunami wins, ties keep current", () => {
    const a = a2sTsunamiToValue(tsunamiEvent());
    const b = a2sTsunamiToValue(tsunamiEvent({ time: "2026/11/28 07:20:00" }));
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
  it("rejects invalid events", () => {
    expect(applyA2sEvent({ kind: "quake" })).toBe("invalid");
    expect(applyA2sEvent(null)).toBe("invalid");
  });
  it("a warning release removes the warning from the active set", () => {
    const warn = {
      kind: "warning",
      key: "warning:\u5BAE\u57CE\u770C",
      updatedAt: "2026-11-28T07:00:00.000Z",
      prefName: "\u5BAE\u57CE\u770C",
      areaName: "\u6771\u90E8",
      headline: "\u5927\u96E8\u8B66\u5831",
      maxSeverity: 3,
      released: false,
      warnings: [{ code: "03", name: "\u5927\u96E8\u8B66\u5831", status: "\u767A\u8868", severity: 3 }],
    };
    expect(applyA2sEvent(warn)).toBe("applied");
    expect(activeWarnings()).toHaveLength(1);
    expect(a2sWarningToValue(warn)?.warnings[0].name).toBe("\u5927\u96E8\u8B66\u5831");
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
describe("connection health (\u5224\u65AD\u8A18\u9332 #21)", () => {
  const now = 17e11;
  it("an open stream is connected regardless of the last REST success", () => {
    expect(deriveA2sConnectionState("open", null, now)).toBe("connected");
    expect(deriveA2sConnectionState("open", now - A2S_CONNECTED_WINDOW_MS * 10, now)).toBe("connected");
  });
  it("a recent successful contact is connected even with the stream down", () => {
    expect(deriveA2sConnectionState("closed", now - 1e3, now)).toBe("connected");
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
const riverEvent = (over = {}) => ({
  kind: "river",
  key: "river:12345",
  updatedAt: "2026-11-28T07:06:00.000Z",
  stationCode: "12345",
  stationName: "\u30C6\u30B9\u30C8\u89B3\u6E2C\u6240",
  riverName: "\u30C6\u30B9\u30C8\u5DDD",
  systemName: "\u30C6\u30B9\u30C8\u6C34\u7CFB",
  metric: "level",
  value: 1.23,
  levelState: "\u901A\u5E38",
  stateSeverity: 0,
  observedAt: "2026/11/28 07:00:00",
  thresholds: { standby: null, caution: null, refuge: null, danger: null, flood: null },
  ...over,
});
function stubFetch(handler) {
  const original = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async (url) => {
    const u = String(url);
    urls.push(u);
    const body = handler(u);
    return { ok: true, status: 200, json: async () => body };
  };
  return { urls, restore: () => (globalThis.fetch = original) };
}
describe("REST refresh health + water seed (\u5224\u65AD\u8A18\u9332 #21)", () => {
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
    globalThis.fetch = async () => {
      throw new Error("down");
    };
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
    globalThis.fetch = async () => {
      throw new Error("down");
    };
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
describe("quake window (\u5224\u65AD\u8A18\u9332 #21)", () => {
  const nowMs = parseJstTime("2026/11/28 07:05:00").getTime();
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
describe("power-outage fallback unit (\u5224\u65AD\u8A18\u9332 #21)", () => {
  it("composes the household total with \u6238 when the hub label is absent", () => {
    const v = {
      key: "power-outage:test",
      utilityId: "tepco",
      utilityName: "\u6771\u4EAC\u96FB\u529B\u30D1\u30EF\u30FC\u30B0\u30EA\u30C3\u30C9",
      prefCode: "12",
      prefName: "\u5343\u8449\u770C",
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
    expect(item.meta).toContain("\u505C\u96FB\u6238\u6570: \u7D041,200\u6238");
    expect(item.meta).not.toContain("\u8ED2");
  });
});
