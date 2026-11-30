/* Tests: lib/attribution.ts — per-event source attribution
   (the Aegis bot's model, family unification stage 2), plus the
   sources[] plumbing through lib/a2s.ts normalization/merging. */

import { describe, expect, it } from "vitest";
import { a2sQuakeToRecord, mergeQuakeRecords } from "@/lib/a2s";
import {
  GENERAL_SOURCE_CREDIT,
  quakeAgencyText,
  quakeAttributionLine,
  quakeDataCredit,
  quakeMapCredit,
} from "@/lib/attribution";

describe("quakeAgencyText", () => {
  it("credits domestic events to JMA/P2P", () => {
    expect(quakeAgencyText({ foreign: false, sources: ["p2p"] })).toBe("気象庁・P2P地震情報");
    expect(quakeAgencyText({ foreign: false, sources: ["dmdss", "p2p"] })).toBe("気象庁・P2P地震情報");
  });

  it("names the contributing foreign agencies", () => {
    expect(quakeAgencyText({ foreign: true, sources: ["usgs"] })).toBe("アメリカ地質調査所（USGS）");
    expect(quakeAgencyText({ foreign: true, sources: ["emsc"] })).toBe("EMSC-CSEM");
    expect(quakeAgencyText({ foreign: true, sources: ["bmkg"] })).toBe(
      "インドネシア気象気候地球物理庁（BMKG）"
    );
    expect(quakeAgencyText({ foreign: true, sources: ["cwa"] })).toBe("台湾中央気象署（CWA）");
  });

  it("joins mixed routes in order and names JMA routes as 気象庁", () => {
    expect(quakeAgencyText({ foreign: true, sources: ["dmdss", "emsc"] })).toBe("気象庁・EMSC-CSEM");
    expect(quakeAgencyText({ foreign: true, sources: ["usgs", "emsc", "p2p"] })).toBe(
      "アメリカ地質調査所（USGS）・EMSC-CSEM・気象庁"
    );
  });

  it("falls back to JMA for a foreign event with no foreign agency", () => {
    // A JMA foreign telegram only: JMA is the announcing body.
    expect(quakeAgencyText({ foreign: true, sources: ["p2p"] })).toBe("気象庁・P2P地震情報");
    expect(quakeAgencyText({ foreign: true, sources: [] })).toBe("気象庁・P2P地震情報");
    expect(quakeAgencyText({ foreign: true, source: "dmdss" })).toBe("気象庁・P2P地震情報");
  });

  it("never claims JMA/P2P for foreign-agency data", () => {
    for (const sources of [["emsc"], ["bmkg"], ["usgs", "dmdss"], ["cwa", "p2p"]]) {
      expect(quakeAgencyText({ foreign: true, sources })).not.toBe("気象庁・P2P地震情報");
    }
  });
});

describe("attribution line and map credit", () => {
  it("formats the event-surface line like the bot footer", () => {
    expect(quakeAttributionLine({ foreign: true, sources: ["emsc"] })).toBe(
      "出典: EMSC-CSEM｜A.A.S 編集電文"
    );
    expect(quakeAttributionLine({ foreign: false, sources: ["p2p"] })).toBe(
      "出典: 気象庁・P2P地震情報｜A.A.S 編集電文"
    );
  });

  it("formats the in-map data credit", () => {
    expect(quakeDataCredit({ foreign: false, sources: ["p2p"] })).toBe("気象庁（P2P地震情報）");
    expect(quakeDataCredit({ foreign: true, sources: ["bmkg"] })).toBe(
      "インドネシア気象気候地球物理庁（BMKG）"
    );
    expect(quakeMapCredit({ foreign: true, sources: ["usgs"] })).toBe(
      "地図: 国土地理院 / 震度: アメリカ地質調査所（USGS）｜A.A.S 編集電文"
    );
    expect(quakeMapCredit({ foreign: false, sources: ["p2p"] })).toBe(
      "地図: 国土地理院 / 震度: 気象庁（P2P地震情報）｜A.A.S 編集電文"
    );
  });

  it("keeps the general footer free of a single-source claim", () => {
    expect(GENERAL_SOURCE_CREDIT).not.toContain("出典: 気象庁・P2P地震情報｜");
    expect(GENERAL_SOURCE_CREDIT).toContain("A.A.S 編集電文");
  });
});

describe("sources plumbing through a2s normalization", () => {
  const quakeEvent = (over: Record<string, unknown> = {}) => ({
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
    lon: 177.0,
    points: [],
    prefScales: [],
    ...over,
  });

  it("carries the upstream sources[] onto the record", () => {
    const rec = a2sQuakeToRecord(quakeEvent({ source: "emsc", sources: ["emsc", "dmdss"] }));
    expect(rec?.sources).toEqual(["emsc", "dmdss"]);
    expect(rec && quakeAgencyText(rec)).toBe("EMSC-CSEM・気象庁");
  });

  it("falls back to the single source route", () => {
    const rec = a2sQuakeToRecord(quakeEvent({ source: "usgs" }));
    expect(rec?.sources).toEqual(["usgs"]);
  });

  it("unions sources across merged reports", () => {
    const a = a2sQuakeToRecord(quakeEvent({ source: "usgs", sources: ["usgs"] }));
    const b = a2sQuakeToRecord(
      quakeEvent({ source: "emsc", sources: ["emsc"], telegramId: "emsc-1", announcedTime: "2026/11/30 12:20:00" })
    );
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    const merged = mergeQuakeRecords([a!, b!], 10);
    expect(merged).toHaveLength(1);
    expect(merged[0].sources).toEqual(expect.arrayContaining(["usgs", "emsc"]));
    expect(quakeAttributionLine(merged[0])).toBe(
      "出典: アメリカ地質調査所（USGS）・EMSC-CSEM｜A.A.S 編集電文"
    );
  });
});
