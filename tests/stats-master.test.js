import { describe, expect, it } from "vitest";
import { riverRowsOf } from "../js/lib/master.js";
import {
  aggregateQuakeStats,
  amedasTimestamp,
  amedasValue,
  buildAmedasRows,
  parseHistoryQuake,
} from "../js/lib/stats.js";
describe("amedasValue / amedasTimestamp", () => {
  it("unwraps [value, flag] pairs", () => {
    expect(amedasValue([21.5, 0])).toBe(21.5);
    expect(amedasValue([null, 1])).toBeNull();
    expect(amedasValue(3)).toBeNull();
    expect(amedasValue("x")).toBeNull();
    expect(amedasValue(null)).toBeNull();
  });
  it("floors the latest time to a 10-minute boundary", () => {
    expect(amedasTimestamp(new Date(2026, 10, 28, 7, 47, 30))).toBe("20261128074000");
    expect(amedasTimestamp(new Date(2026, 0, 3, 0, 0, 0))).toBe("20260103000000");
  });
});
describe("buildAmedasRows", () => {
  const table = {
    36201: { kjName: "\u4ED9\u53F0" },
    33301: { kjName: "\u76DB\u5CA1" },
    99999: { kjName: "\u6B20\u6E2C\u5C40" },
  };
  const data = {
    36201: {
      temp: [20.1, 0],
      humidity: [55, 0],
      precipitation10m: [0.5, 0],
      wind: [3.2, 0],
      windDirection: [90, 0],
      snow: [0, 0],
      pressure: [1013.2, 0],
    },
    33301: { temp: [18, 0], humidity: [60, 0], precipitation10m: [null, 1], wind: [2, 0], windDirection: [180, 0] },
    99999: {
      temp: [null, 1],
      humidity: [null, 1],
      precipitation10m: [null, 1],
      wind: [null, 1],
      windDirection: [null, 1],
    },
  };
  it("keeps rows with any of temp / precip10 / wind, dropping all-missing rows", () => {
    const rows = buildAmedasRows(table, data);
    expect(rows.map((r) => r.name).sort()).toEqual(["\u4ED9\u53F0", "\u76DB\u5CA1"]);
    const sendai = rows.find((r) => r.name === "\u4ED9\u53F0");
    expect(sendai).toMatchObject({ temp: 20.1, precip10: 0.5, wind: 3.2, windDir: 90 });
  });
  it("returns an empty list for unusable input", () => {
    expect(buildAmedasRows(null, null)).toEqual([]);
  });
});
describe("parseHistoryQuake", () => {
  it("normalises a P2P 551 entry", () => {
    const q = parseHistoryQuake({
      id: "abc",
      earthquake: {
        time: "2026/11/28 07:05:00",
        hypocenter: { name: "\u5BAE\u57CE\u770C\u6C96" },
        maxScale: 40,
        magnitude: { value: 5.1 },
        depth: { value: 40 },
      },
      issue: { type: "DetailScale" },
      points: [{ pref: "\u5BAE\u57CE\u770C", addr: "\u4ED9\u53F0\u5BAE\u57CE\u91CE\u533A\u4E94\u8F2A", scale: 40 }],
    });
    expect(q).not.toBeNull();
    expect(q.hypocenter).toBe("\u5BAE\u57CE\u770C\u6C96");
    expect(q.maxScale).toBe(40);
    expect(q.magnitude).toBe(5.1);
    expect(q.depthKm).toBe(40);
    expect(q.points[0].addr).toBe("\u4ED9\u53F0\u5BAE\u57CE\u91CE\u533A\u4E94\u8F2A");
  });
  it("rejects entries without an earthquake block", () => {
    expect(parseHistoryQuake({})).toBeNull();
    expect(parseHistoryQuake(null)).toBeNull();
  });
});
describe("aggregateQuakeStats", () => {
  const now = new Date(2026, 10, 28, 12, 0, 0).getTime();
  const mk = (time, maxScale, prefs) => ({
    id: time,
    time,
    hypocenter: "x",
    maxScale,
    magnitude: null,
    depthKm: null,
    points: prefs.map((pref) => ({ pref, addr: `${pref}\u306E\u70B9`, scale: maxScale })),
  });
  const records = [
    mk("2026/11/27 10:00:00", 45, ["\u5BAE\u57CE\u770C", "\u5BAE\u57CE\u770C", "\u5CA9\u624B\u770C"]),
    mk("2026/11/26 09:00:00", -1, ["\u5BAE\u57CE\u770C"]),
    mk("2026/10/01 09:00:00", 70, ["\u5317\u6D77\u9053"]),
  ];
  it("counts a quake once per prefecture and buckets unknown scales", () => {
    const stats = aggregateQuakeStats(records, 7, now);
    expect(stats.total).toBe(2);
    const sum = stats.byScale.reduce((s, r) => s + r.count, 0);
    expect(sum).toBe(2);
    expect(stats.byScale.find((r) => r.scale === -1)?.count).toBe(1);
    expect(stats.byScale.find((r) => r.scale === 45)?.count).toBe(1);
    expect(stats.byPref.find((r) => r.pref === "\u5BAE\u57CE\u770C")?.count).toBe(2);
    expect(stats.byPref.find((r) => r.pref === "\u5CA9\u624B\u770C")?.count).toBe(1);
    expect(stats.strongest?.maxScale).toBe(45);
  });
  it("widens the window with the period", () => {
    expect(aggregateQuakeStats(records, 90, now).total).toBe(3);
  });
});
describe("riverRowsOf", () => {
  it("summarises lines and points from wrapped and bare shapes", () => {
    const data = {
      rivers: {
        "\u5317\u4E0A\u5DDD": {
          lines: [
            [
              [141, 39],
              [141.1, 39.1],
            ],
            [[141.2, 39.2]],
          ],
        },
        "\u58CA\u308C\u305F\u5DDD": { lines: "nope" },
      },
    };
    const rows = riverRowsOf(data);
    expect(rows).toEqual([{ name: "\u5317\u4E0A\u5DDD", lineCount: 2, pointCount: 3 }]);
    expect(riverRowsOf(data.rivers)).toEqual(rows);
  });
  it("returns null for non-objects", () => {
    expect(riverRowsOf(null)).toBeNull();
    expect(riverRowsOf([1, 2])).toBeNull();
    expect(riverRowsOf("x")).toBeNull();
  });
});
