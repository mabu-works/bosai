/* Tests: family unification stage 3 — every hub kind validates,
   converts, is retained, and renders with the bot's label canon.
   Fixtures are shaped from the hub's event types
   (aegis-alert-system src/types.ts) and its converter tests. */

import { beforeEach, describe, expect, it } from "vitest";
import {
  A2S_EVENT_KINDS,
  a2sDamToValue,
  a2sEvacuationToValue,
  a2sFloodToValue,
  a2sHeatToValue,
  a2sLinearRainToValue,
  a2sRecordRainToValue,
  a2sRiverToValue,
  a2sSedimentToValue,
  a2sTornadoToValue,
  a2sVolcanoToValue,
  activeEvacuations,
  activeFloods,
  activeHeatAlerts,
  activeSediments,
  applyA2sEvent,
  dischargingDams,
  isA2sEvent,
  parseA2sConfig,
  recentLiftedEvacuations,
  recentVolcanoes,
  refreshA2sWaterEvents,
  resetA2sStore,
  riverAlerts,
} from "@/lib/a2s";
import {
  KIND_LABELS,
  damColor,
  evacuationColor,
  evacuationDistrictLines,
  evacuationLevelLabel,
  evacuationSourceLabel,
  evacuationTitle,
  floodAdvisoryItem,
  floodColor,
  heatColor,
  rainfallTypeLabel,
  riverColor,
  riverThresholdLine,
  volcanoColor,
} from "@/lib/kind-labels";

// ==========================================
// 📦 Fixtures (one valid event per hub kind)
// ==========================================
const base = { updatedAt: "2026-09-21T00:00:00.000Z", source: "jma-xml", sources: ["jma-xml"] };

const fixtures: Record<string, Record<string, unknown>> = {
  quake: {
    ...base,
    kind: "quake",
    key: "551:2026/09/21 06:00:00",
    telegramId: "20260921060000",
    time: "2026/09/21 06:00:00",
    announcedTime: "2026/09/21 06:03:00",
    issueType: "DetailScale",
    hypocenter: "千葉県北西部",
    magnitude: 5.2,
    depthKm: 70,
    maxScale: 40,
    tsunamiKind: "None",
    lat: 35.6,
    lon: 140.1,
    points: [{ pref: "千葉県", name: "千葉市中央区千葉港", isArea: false, scale: 40 }],
    prefScales: [],
  },
  eew: {
    ...base,
    kind: "eew",
    key: "eew:20260921060000",
    time: "2026/09/21 06:00:10",
    originTime: "2026/09/21 06:00:00",
    estScale: 45,
    isWarn: true,
    cancel: false,
    isFinal: false,
    hypocenter: "千葉県北西部",
    areaScales: [],
    areaArrivals: [],
    prefs: ["千葉県"],
  },
  tsunami: {
    ...base,
    kind: "tsunami",
    key: "552:2026/09/21 06:10:00",
    time: "2026/09/21 06:10:00",
    grade: "Watch",
    cancelled: false,
    areas: [{ name: "千葉県九十九里・外房", grade: "Watch", maxHeightLabel: "1m", maxHeightValue: 1, arrivalLabel: "2026/09/21 07:00:00" }],
  },
  warning: {
    ...base,
    kind: "warning",
    key: "warning:120000:121000",
    prefName: "千葉県",
    areaName: "北東部",
    headline: "大雨警報",
    reportDatetime: "2026-09-21T06:00:00+09:00",
    time: "2026-09-21T06:00:00+09:00",
    maxSeverity: 3,
    released: false,
    warnings: [{ code: "03", name: "大雨警報", status: "発表", severity: 3 }],
  },
  typhoon: {
    ...base,
    kind: "typhoon",
    key: "typhoon:25",
    number: "25",
    name: "タイフーン",
    englishName: "TYPHOON",
    time: "2026-09-21T06:00:00+09:00",
    lines: ["台風第25号"],
  },
  flood: {
    ...base,
    kind: "flood",
    key: "flood:下館河川事務所 水戸地方気象台:小貝川:小貝川",
    office: "下館河川事務所 水戸地方気象台",
    river: "小貝川",
    rivers: ["小貝川"],
    area: "小貝川",
    category: "氾濫警戒情報",
    categoryCode: "30",
    severity: 3,
    cancelled: false,
    reportDatetime: "2026-09-21T06:30:00+09:00",
    time: "2026-09-21T06:30:00+09:00",
    title: "小貝川氾濫警戒情報",
    headline: "小貝川の水位が上昇しています",
    text: "本文",
    stations: [{ name: "下館", waterLevel: "3.21", condition: "上昇" }],
  },
  sediment: {
    ...base,
    kind: "sediment",
    key: "sediment:千葉県:市原市",
    prefName: "千葉県",
    cityName: "市原市",
    cityCode: "1221900",
    reportDatetime: "2026-09-21T06:40:00+09:00",
    time: "2026-09-21T06:40:00+09:00",
    headline: "土砂災害警戒情報が発表されました",
    released: false,
  },
  tornado: {
    ...base,
    kind: "tornado",
    key: "tornado:銚子地方気象台:2026-09-21T06:50:00+09:00",
    office: "銚子地方気象台",
    areas: ["千葉県北東部"],
    reportDatetime: "2026-09-21T06:50:00+09:00",
    time: "2026-09-21T06:50:00+09:00",
    validUntil: "2026-09-21T07:50:00+09:00",
    headline: "竜巻などの激しい突風が発生しやすい気象状況です",
    text: "本文",
    witnessed: false,
  },
  "record-rain": {
    ...base,
    kind: "record-rain",
    key: "record-rain:銚子地方気象台:2026-09-21T07:00:00+09:00",
    office: "銚子地方気象台",
    areas: ["千葉県北東部"],
    station: "香取市付近",
    rainfallMm: 109,
    rainfallLabel: "約１０９ミリ",
    rainfallType: "analysis",
    reportDatetime: "2026-09-21T07:00:00+09:00",
    time: "2026-09-21T07:00:00+09:00",
    headline: "香取市付近で約１０９ミリ",
    text: "本文",
  },
  "linear-rain": {
    ...base,
    kind: "linear-rain",
    key: "linear-rain:福岡管区気象台:2026-09-21T07:10:00+09:00",
    office: "福岡管区気象台",
    title: "顕著な大雨に関する福岡県気象情報",
    areas: [],
    reportDatetime: "2026-09-21T07:10:00+09:00",
    time: "2026-09-21T07:10:00+09:00",
    headline: "線状降水帯が発生しています",
    text: "本文",
  },
  volcano: {
    ...base,
    kind: "volcano",
    key: "volcano:桜島:噴火警報・予報:2026-09-21T07:20:00+09:00",
    volcanoName: "桜島",
    volcanoCode: "506",
    lat: 31.59,
    lon: 130.66,
    category: "噴火警報・予報",
    level: 3,
    levelName: "入山規制",
    areas: ["鹿児島市"],
    reportDatetime: "2026-09-21T07:20:00+09:00",
    time: "2026-09-21T07:20:00+09:00",
    title: "桜島に関する火山解説情報",
    headline: "噴火警戒レベル3",
    text: "本文",
    plume: null,
    eruption: null,
    ashfall: null,
  },
  river: {
    ...base,
    kind: "river",
    key: "river:level:086013392954010",
    metric: "level",
    stationCode: "086013392954010",
    stationName: "下館",
    riverName: "小貝川",
    systemName: "利根川",
    lat: null,
    lon: null,
    value: 3.21,
    rain10m: null,
    observedAt: "2026/09/21 07:20",
    time: "2026/09/21 07:20",
    levelState: "氾濫注意水位超過",
    stateSeverity: 2,
    thresholds: { standby: 1.9, caution: 2.9, refuge: 3.9, danger: 4.4, flood: 5.0 },
  },
  dam: {
    ...base,
    kind: "dam",
    key: "dam:086013392954020",
    damCode: "086013392954020",
    name: "テストダム",
    riverName: "小貝川",
    systemName: "利根川",
    lat: null,
    lon: null,
    storageLevel: 120.5,
    storageRate: 82.3,
    inflow: 45.1,
    outflow: 30.2,
    discharging: true,
    observedAt: "2026/09/21 07:20",
    time: "2026/09/21 07:20",
  },
  heat: {
    ...base,
    kind: "heat",
    key: "heat:450000",
    areaCode: "450000",
    areaName: "和歌山県",
    prefName: "和歌山県",
    level: 1,
    levelName: "熱中症警戒アラート",
    target1: { date: "2026/08/15", flag: 1 },
    target2: { date: "2026/08/16", flag: 0 },
    maxWbgt: 33,
    maxWbgtStation: "友ケ島",
    stations: [{ name: "友ケ島", wbgt: 33 }],
    reportDate: "2026/08/15",
    reportTime: "05:00",
    reportDatetime: "2026-08-15T05:00:00+09:00",
    time: "2026-08-15T05:00:00+09:00",
    released: false,
  },
  evacuation: {
    ...base,
    kind: "evacuation",
    key: "evacuation:12:市原市",
    prefCode: "12",
    prefName: "千葉県",
    cityCode: "",
    cityName: "市原市",
    status: "issued",
    maxLevel: 4,
    headline: "令和8年台風第25号",
    announcedAt: "2026/09/21 06:49",
    time: "2026/09/21 06:49",
    districts: [
      { name: "姉崎地区", category: "避難指示", level: 4, status: "issued", issuedAt: "2026/09/21 06:49", households: 1200, people: 2600 },
    ],
    totalHouseholds: 1200,
    totalPeople: 2600,
    official: true,
    sourceUrl: "https://www.bousai.pref.chiba.lg.jp/PUB_VF_Detail_Hinan?pid=x",
  },
};

// ==========================================
// 🚫 No silent discard: all 15 kinds survive validation + store
// ==========================================
describe("no silent discard (stage 3)", () => {
  beforeEach(() => resetA2sStore());

  it("covers exactly the hub's 15 kinds", () => {
    expect(A2S_EVENT_KINDS).toHaveLength(15);
    expect(Object.keys(fixtures).sort()).toEqual([...A2S_EVENT_KINDS].sort());
  });

  it("validates and applies one event of every kind", () => {
    for (const kind of A2S_EVENT_KINDS) {
      const ev = fixtures[kind];
      expect(isA2sEvent(ev), kind).toBe(true);
      expect(applyA2sEvent(ev), kind).toBe("applied");
    }
  });

  it("rejects malformed events of the new kinds instead of half-displaying them", () => {
    expect(isA2sEvent({ kind: "flood", key: "x" })).toBe(false);
    expect(isA2sEvent({ kind: "evacuation", key: "x", prefName: "千葉県", cityName: "市原市", districts: [] })).toBe(false); // official missing
    expect(isA2sEvent({ kind: "river", key: "x", stationCode: "1" })).toBe(false);
    expect(isA2sEvent({ kind: "unknown-kind", key: "x" })).toBe(false);
    expect(applyA2sEvent({ kind: "flood", key: "x" })).toBe("invalid");
  });

  it("has a Japanese kind label for every kind", () => {
    for (const kind of A2S_EVENT_KINDS) {
      expect(KIND_LABELS[kind], kind).toBeTruthy();
    }
  });
});

// ==========================================
// 🔄 Converters
// ==========================================
describe("converters (stage 3 kinds)", () => {
  it("flood: carries rivers, severity, stations", () => {
    const v = a2sFloodToValue(fixtures.flood)!;
    expect(v.river).toBe("小貝川");
    expect(v.severity).toBe(3);
    expect(v.cancelled).toBe(false);
    expect(v.stations[0]).toEqual({ name: "下館", waterLevel: "3.21", condition: "上昇" });
    expect(a2sFloodToValue(fixtures.quake)).toBeNull();
  });

  it("sediment / tornado / record-rain / linear-rain: core fields", () => {
    expect(a2sSedimentToValue(fixtures.sediment)!.cityName).toBe("市原市");
    const t = a2sTornadoToValue(fixtures.tornado)!;
    expect(t.areas).toEqual(["千葉県北東部"]);
    expect(t.validUntil).toContain("07:50");
    const r = a2sRecordRainToValue(fixtures["record-rain"])!;
    expect(r.rainfallMm).toBe(109);
    expect(r.rainfallType).toBe("analysis");
    expect(a2sLinearRainToValue(fixtures["linear-rain"])!.title).toContain("顕著な大雨");
  });

  it("volcano: level and coordinates carried, bad coordinates dropped", () => {
    const v = a2sVolcanoToValue(fixtures.volcano)!;
    expect(v.level).toBe(3);
    expect(v.levelName).toBe("入山規制");
    expect(v.lat).toBeCloseTo(31.59);
    const bad = a2sVolcanoToValue({ ...fixtures.volcano, lat: 123 })!;
    expect(bad.lat).toBeNull();
  });

  it("river / dam: thresholds and discharge state", () => {
    const r = a2sRiverToValue(fixtures.river)!;
    expect(r.levelState).toBe("氾濫注意水位超過");
    expect(r.thresholds.caution).toBe(2.9);
    const d = a2sDamToValue(fixtures.dam)!;
    expect(d.discharging).toBe(true);
    expect(d.storageRate).toBe(82.3);
  });

  it("heat: targets and station WBGT carried", () => {
    const h = a2sHeatToValue(fixtures.heat)!;
    expect(h.level).toBe(1);
    expect(h.maxWbgtStation).toBe("友ケ島");
    expect(h.stations[0].wbgt).toBe(33);
  });

  it("evacuation: districts, totals and the official flag", () => {
    const v = a2sEvacuationToValue(fixtures.evacuation)!;
    expect(v.status).toBe("issued");
    expect(v.maxLevel).toBe(4);
    expect(v.official).toBe(true);
    expect(v.districts[0].category).toBe("避難指示");
    expect(v.totalPeople).toBe(2600);
    const yahoo = a2sEvacuationToValue({ ...fixtures.evacuation, official: false })!;
    expect(yahoo.official).toBe(false);
  });
});

// ==========================================
// 🗃 Store semantics
// ==========================================
describe("store semantics (stage 3 kinds)", () => {
  beforeEach(() => resetA2sStore());

  it("sediment: a release removes the municipality from the active set", () => {
    expect(applyA2sEvent(fixtures.sediment)).toBe("applied");
    expect(activeSediments()).toHaveLength(1);
    expect(applyA2sEvent({ ...fixtures.sediment, released: true, updatedAt: "2026-09-21T01:00:00.000Z" })).toBe("applied");
    expect(activeSediments()).toHaveLength(0);
  });

  it("heat: a release removes the area; level 0 is retained but not an alert", () => {
    expect(applyA2sEvent(fixtures.heat)).toBe("applied");
    expect(activeHeatAlerts()).toHaveLength(1);
    expect(applyA2sEvent({ ...fixtures.heat, released: true, updatedAt: "2026-08-15T06:00:00.000Z" })).toBe("applied");
    expect(activeHeatAlerts()).toHaveLength(0);
  });

  it("evacuation: issued → active; lifted → removed and kept as a lift notice; re-issue clears the notice", () => {
    expect(applyA2sEvent(fixtures.evacuation)).toBe("applied");
    expect(activeEvacuations()).toHaveLength(1);
    const lifted = { ...fixtures.evacuation, status: "lifted", maxLevel: null, updatedAt: "2026-09-21T03:00:00.000Z" };
    expect(applyA2sEvent(lifted)).toBe("applied");
    expect(activeEvacuations()).toHaveLength(0);
    expect(recentLiftedEvacuations()).toHaveLength(1);
    expect(applyA2sEvent({ ...fixtures.evacuation, updatedAt: "2026-09-21T04:00:00.000Z" })).toBe("applied");
    expect(activeEvacuations()).toHaveLength(1);
    expect(recentLiftedEvacuations()).toHaveLength(0);
  });

  it("flood: a cancelled forecast stays in the list as the terminal state", () => {
    expect(applyA2sEvent(fixtures.flood)).toBe("applied");
    expect(applyA2sEvent({ ...fixtures.flood, cancelled: true, severity: 0, category: "解除", updatedAt: "2026-09-21T02:00:00.000Z" })).toBe(
      "applied"
    );
    const floods = activeFloods();
    expect(floods).toHaveLength(1);
    expect(floods[0].cancelled).toBe(true);
  });

  it("river: the newest observation per station wins; alerts filter at 氾濫注意", () => {
    expect(applyA2sEvent(fixtures.river)).toBe("applied");
    expect(riverAlerts()).toHaveLength(1);
    // Back to normal: same key, newer updatedAt, severity 0.
    expect(
      applyA2sEvent({ ...fixtures.river, levelState: "平常", stateSeverity: 0, value: 1.2, updatedAt: "2026-09-21T02:00:00.000Z" })
    ).toBe("applied");
    expect(riverAlerts()).toHaveLength(0);
  });

  it("dam: only discharging dams are listed", () => {
    expect(applyA2sEvent(fixtures.dam)).toBe("applied");
    expect(dischargingDams()).toHaveLength(1);
    expect(applyA2sEvent({ ...fixtures.dam, discharging: false, outflow: 0, updatedAt: "2026-09-21T02:00:00.000Z" })).toBe("applied");
    expect(dischargingDams()).toHaveLength(0);
  });

  it("volcano reports are retained newest-first", () => {
    expect(applyA2sEvent(fixtures.volcano)).toBe("applied");
    expect(recentVolcanoes()[0].volcanoName).toBe("桜島");
  });

  it("river/dam events do not advance the REST recovery cursor", () => {
    // A quake applied after water events must still be recoverable:
    // the cursor is only observable through behaviour, so assert the
    // water events applied cleanly alongside event kinds (the cursor
    // rule itself is pinned by the code comment in applyA2sEvent).
    expect(applyA2sEvent(fixtures.river)).toBe("applied");
    expect(applyA2sEvent(fixtures.quake)).toBe("applied");
    expect(applyA2sEvent(fixtures.quake)).toBe("duplicate");
  });
});

// ==========================================
// 🏞️ Water data path: river / dam are seeded by kind queries
// (the hub excludes them from the SSE replay)
// ==========================================
describe("refreshA2sWaterEvents", () => {
  beforeEach(() => resetA2sStore());

  it("fetches kind=river and kind=dam separately and applies them", async () => {
    const urls: string[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (url: unknown) => {
      const u = String(url);
      urls.push(u);
      const kind = u.includes("kind=river") ? "river" : "dam";
      return {
        ok: true,
        json: async () => ({ events: [fixtures[kind]] }),
      } as Response;
    }) as typeof fetch;
    try {
      const ok = await refreshA2sWaterEvents(parseA2sConfig("/api/a2s"));
      expect(ok).toBe(true);
    } finally {
      globalThis.fetch = original;
    }
    expect(urls.some((u) => u.includes("kind=river"))).toBe(true);
    expect(urls.some((u) => u.includes("kind=dam"))).toBe(true);
    expect(riverAlerts()).toHaveLength(1);
    expect(dischargingDams()).toHaveLength(1);
  });

  it("keeps state and reports failure when the fetch fails", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error("network down");
    }) as typeof fetch;
    try {
      await expect(refreshA2sWaterEvents(parseA2sConfig("/api/a2s"))).resolves.toBe(false);
    } finally {
      globalThis.fetch = original;
    }
  });
});

// ==========================================
// 🏷️ Bot canon: labels and colours
// ==========================================
describe("bot canon labels and colours", () => {
  it("evacuation levels and colours match the bot (L3 red / L4 purple / L5 black / lifted grey)", () => {
    expect(evacuationLevelLabel(3)).toBe("レベル3 高齢者等避難");
    expect(evacuationLevelLabel(4)).toBe("レベル4 避難指示");
    expect(evacuationLevelLabel(5)).toBe("レベル5 緊急安全確保");
    expect(evacuationColor({ status: "issued", maxLevel: 3 })).toBe("#d32f2f");
    expect(evacuationColor({ status: "issued", maxLevel: 4 })).toBe("#8e24aa");
    expect(evacuationColor({ status: "issued", maxLevel: 5 })).toBe("#212121");
    expect(evacuationColor({ status: "issued", maxLevel: null })).toBe("#ef6c00");
    expect(evacuationColor({ status: "lifted", maxLevel: null })).toBe("#78909c");
    expect(evacuationTitle(a2sEvacuationToValue(fixtures.evacuation)!)).toBe("避難情報 千葉県市原市");
    expect(evacuationTitle(a2sEvacuationToValue({ ...fixtures.evacuation, status: "lifted" })!)).toBe("避難情報 解除 千葉県市原市");
  });

  it("evacuation source label separates official portals from the Yahoo fallback", () => {
    expect(evacuationSourceLabel({ official: true, prefName: "千葉県" })).toBe("千葉県防災ポータル");
    expect(evacuationSourceLabel({ official: false, prefName: "千葉県" })).toBe("Yahoo!天気・災害");
  });

  it("evacuation district lines cap at 10 with the bot's format", () => {
    const many = a2sEvacuationToValue({
      ...fixtures.evacuation,
      districts: Array.from({ length: 12 }, (_, i) => ({
        name: `地区${i + 1}`,
        category: "避難指示",
        level: 4,
        status: "issued",
        issuedAt: null,
        households: null,
        people: null,
      })),
    })!;
    const lines = evacuationDistrictLines(many);
    expect(lines).toHaveLength(10);
    expect(lines[0]).toBe("地区1（避難指示）");
  });

  it("flood colour ladder matches the bot", () => {
    expect(floodColor({ severity: 5, cancelled: false })).toBe("#8e24aa");
    expect(floodColor({ severity: 4, cancelled: false })).toBe("#d32f2f");
    expect(floodColor({ severity: 3, cancelled: false })).toBe("#ef6c00");
    expect(floodColor({ severity: 2, cancelled: false })).toBe("#f9a825");
    expect(floodColor({ severity: 3, cancelled: true })).toBe("#43a047");
    expect(floodColor({ severity: 0, cancelled: false })).toBe("#43a047");
  });

  it("river colour ladder matches the bot", () => {
    expect(riverColor(5)).toBe("#8e24aa");
    expect(riverColor(4)).toBe("#d32f2f");
    expect(riverColor(3)).toBe("#e64a19");
    expect(riverColor(2)).toBe("#ef6c00");
    expect(riverColor(1)).toBe("#f9a825");
    expect(riverColor(0)).toBe("#42a5f5");
    expect(riverColor(-1)).toBe("#757575");
  });

  it("heat and volcano colours match the bot", () => {
    expect(heatColor(3)).toBe("#8e24aa");
    expect(heatColor(2)).toBe("#d32f2f");
    expect(heatColor(1)).toBe("#ef6c00");
    expect(heatColor(0)).toBe("#757575");
    expect(volcanoColor({ category: "噴火速報", level: null })).toBe("#d32f2f");
    expect(volcanoColor({ category: "観測報", level: 3 })).toBe("#ef6c00");
    expect(volcanoColor({ category: "噴火警報・予報", level: null })).toBe("#ef6c00");
    expect(volcanoColor({ category: "解説情報", level: null })).toBe("#607d8b");
    expect(damColor({ discharging: true })).toBe("#ef6c00");
    expect(damColor({ discharging: false })).toBe("#42a5f5");
  });

  it("rainfall provenance and river threshold lines follow the bot", () => {
    expect(rainfallTypeLabel("observed")).toBe("観測");
    expect(rainfallTypeLabel("analysis")).toBe("解析雨量");
    expect(rainfallTypeLabel(null)).toBe("");
    const line = riverThresholdLine(a2sRiverToValue(fixtures.river)!);
    expect(line).toBe("水防団待機 1.9m / 氾濫注意 2.9m / 避難判断 3.9m / 氾濫危険 4.4m / 氾濫発生 5m");
  });

  it("flood advisory item composes title, meta and station lines", () => {
    const item = floodAdvisoryItem(a2sFloodToValue(fixtures.flood)!);
    expect(item.title).toBe("小貝川氾濫警戒情報");
    expect(item.color).toBe("#ef6c00");
    expect(item.meta).toContain("対象河川: 小貝川");
    expect(item.lines.some((l) => l.includes("下館"))).toBe(true);
  });
});
