import { describe, expect, it } from "vitest";
import { a2sQuakeToRecord, mergeQuakeRecords } from "../js/lib/a2s.js";
import {
  GENERAL_SOURCE_CREDIT,
  quakeAgencyText,
  quakeAttributionLine,
  quakeDataCredit,
  quakeMapCredit,
} from "../js/lib/attribution.js";
describe("quakeAgencyText", () => {
  it("credits domestic events to JMA/P2P", () => {
    expect(quakeAgencyText({ foreign: false, sources: ["p2p"] })).toBe(
      "\u6C17\u8C61\u5E81\u30FBP2P\u5730\u9707\u60C5\u5831",
    );
    expect(quakeAgencyText({ foreign: false, sources: ["dmdss", "p2p"] })).toBe(
      "\u6C17\u8C61\u5E81\u30FBP2P\u5730\u9707\u60C5\u5831",
    );
  });
  it("names the contributing foreign agencies", () => {
    expect(quakeAgencyText({ foreign: true, sources: ["usgs"] })).toBe(
      "\u30A2\u30E1\u30EA\u30AB\u5730\u8CEA\u8ABF\u67FB\u6240\uFF08USGS\uFF09",
    );
    expect(quakeAgencyText({ foreign: true, sources: ["emsc"] })).toBe("EMSC-CSEM");
    expect(quakeAgencyText({ foreign: true, sources: ["bmkg"] })).toBe(
      "\u30A4\u30F3\u30C9\u30CD\u30B7\u30A2\u6C17\u8C61\u6C17\u5019\u5730\u7403\u7269\u7406\u5E81\uFF08BMKG\uFF09",
    );
    expect(quakeAgencyText({ foreign: true, sources: ["cwa"] })).toBe(
      "\u53F0\u6E7E\u4E2D\u592E\u6C17\u8C61\u7F72\uFF08CWA\uFF09",
    );
  });
  it("joins mixed routes in order and names JMA routes as \u6C17\u8C61\u5E81", () => {
    expect(quakeAgencyText({ foreign: true, sources: ["dmdss", "emsc"] })).toBe("\u6C17\u8C61\u5E81\u30FBEMSC-CSEM");
    expect(quakeAgencyText({ foreign: true, sources: ["usgs", "emsc", "p2p"] })).toBe(
      "\u30A2\u30E1\u30EA\u30AB\u5730\u8CEA\u8ABF\u67FB\u6240\uFF08USGS\uFF09\u30FBEMSC-CSEM\u30FB\u6C17\u8C61\u5E81",
    );
  });
  it("falls back to JMA for a foreign event with no foreign agency", () => {
    expect(quakeAgencyText({ foreign: true, sources: ["p2p"] })).toBe(
      "\u6C17\u8C61\u5E81\u30FBP2P\u5730\u9707\u60C5\u5831",
    );
    expect(quakeAgencyText({ foreign: true, sources: [] })).toBe("\u6C17\u8C61\u5E81\u30FBP2P\u5730\u9707\u60C5\u5831");
    expect(quakeAgencyText({ foreign: true, source: "dmdss" })).toBe(
      "\u6C17\u8C61\u5E81\u30FBP2P\u5730\u9707\u60C5\u5831",
    );
  });
  it("never claims JMA/P2P for foreign-agency data", () => {
    for (const sources of [["emsc"], ["bmkg"], ["usgs", "dmdss"], ["cwa", "p2p"]]) {
      expect(quakeAgencyText({ foreign: true, sources })).not.toBe(
        "\u6C17\u8C61\u5E81\u30FBP2P\u5730\u9707\u60C5\u5831",
      );
    }
  });
});
describe("attribution line and map credit", () => {
  it("formats the event-surface line like the bot footer", () => {
    expect(quakeAttributionLine({ foreign: true, sources: ["emsc"] })).toBe(
      "\u51FA\u5178: EMSC-CSEM\uFF5CA.A.S \u7DE8\u96C6\u96FB\u6587",
    );
    expect(quakeAttributionLine({ foreign: false, sources: ["p2p"] })).toBe(
      "\u51FA\u5178: \u6C17\u8C61\u5E81\u30FBP2P\u5730\u9707\u60C5\u5831\uFF5CA.A.S \u7DE8\u96C6\u96FB\u6587",
    );
  });
  it("formats the in-map data credit", () => {
    expect(quakeDataCredit({ foreign: false, sources: ["p2p"] })).toBe(
      "\u6C17\u8C61\u5E81\uFF08P2P\u5730\u9707\u60C5\u5831\uFF09",
    );
    expect(quakeDataCredit({ foreign: true, sources: ["bmkg"] })).toBe(
      "\u30A4\u30F3\u30C9\u30CD\u30B7\u30A2\u6C17\u8C61\u6C17\u5019\u5730\u7403\u7269\u7406\u5E81\uFF08BMKG\uFF09",
    );
    expect(quakeMapCredit({ foreign: true, sources: ["usgs"] })).toBe(
      "\u5730\u56F3: \u56FD\u571F\u5730\u7406\u9662 / \u9707\u5EA6: \u30A2\u30E1\u30EA\u30AB\u5730\u8CEA\u8ABF\u67FB\u6240\uFF08USGS\uFF09\uFF5CA.A.S \u7DE8\u96C6\u96FB\u6587",
    );
    expect(quakeMapCredit({ foreign: false, sources: ["p2p"] })).toBe(
      "\u5730\u56F3: \u56FD\u571F\u5730\u7406\u9662 / \u9707\u5EA6: \u6C17\u8C61\u5E81\uFF08P2P\u5730\u9707\u60C5\u5831\uFF09\uFF5CA.A.S \u7DE8\u96C6\u96FB\u6587",
    );
  });
  it("keeps the general footer free of a single-source claim", () => {
    expect(GENERAL_SOURCE_CREDIT).not.toContain(
      "\u51FA\u5178: \u6C17\u8C61\u5E81\u30FBP2P\u5730\u9707\u60C5\u5831\uFF5C",
    );
    expect(GENERAL_SOURCE_CREDIT).toContain("A.A.S \u7DE8\u96C6\u96FB\u6587");
  });
});
describe("sources plumbing through a2s normalization", () => {
  const quakeEvent = (over = {}) => ({
    kind: "quake",
    key: "551:2026/11/30 12:08:00|@51.6,177.0",
    telegramId: "6b0cf37c71973906912546c5",
    time: "2026/11/30 12:08:00",
    announcedTime: "2026/11/30 12:54:35",
    originTime: "2026/11/30 12:08:00",
    issueType: "Foreign",
    hypocenter: "Rat Islands, Aleutian Islands",
    magnitude: 7.5,
    depthKm: 10,
    maxScale: -1,
    tsunamiKind: "Unknown",
    foreign: true,
    lat: 51.6,
    lon: 177,
    points: [],
    prefScales: [],
    ...over,
  });
  it("carries the upstream sources[] onto the record", () => {
    const rec = a2sQuakeToRecord(quakeEvent({ source: "emsc", sources: ["emsc", "dmdss"] }));
    expect(rec?.sources).toEqual(["emsc", "dmdss"]);
    expect(rec && quakeAgencyText(rec)).toBe("EMSC-CSEM\u30FB\u6C17\u8C61\u5E81");
  });
  it("falls back to the single source route", () => {
    const rec = a2sQuakeToRecord(quakeEvent({ source: "usgs" }));
    expect(rec?.sources).toEqual(["usgs"]);
  });
  it("unions sources across merged reports", () => {
    const a = a2sQuakeToRecord(quakeEvent({ source: "usgs", sources: ["usgs"] }));
    const b = a2sQuakeToRecord(
      quakeEvent({ source: "emsc", sources: ["emsc"], telegramId: "emsc-1", announcedTime: "2026/11/30 12:20:00" }),
    );
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    const merged = mergeQuakeRecords([a, b], 10);
    expect(merged).toHaveLength(1);
    expect(merged[0].sources).toEqual(expect.arrayContaining(["usgs", "emsc"]));
    expect(quakeAttributionLine(merged[0])).toBe(
      "\u51FA\u5178: \u30A2\u30E1\u30EA\u30AB\u5730\u8CEA\u8ABF\u67FB\u6240\uFF08USGS\uFF09\u30FBEMSC-CSEM\uFF5CA.A.S \u7DE8\u96C6\u96FB\u6587",
    );
  });
});
