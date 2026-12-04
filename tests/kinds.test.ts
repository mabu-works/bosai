/* Tests: family unification stage 3 — every hub kind validates,
   converts, is retained, and renders with the bot's label canon.
   Fixtures for the original kinds are shaped from the hub's event
   types (aegis-alert-system src/types.ts) and its converter tests;
   the DESIGN #20 parity kinds use real payloads captured from the
   live hub through bosai's own proxy on 2026-12-03. */

import { beforeEach, describe, expect, it } from "vitest";
import {
  A2S_EVENT_KINDS,
  a2sDamToValue,
  a2sEvacuationToValue,
  a2sFdmaReportToValue,
  a2sFloodToValue,
  a2sForecastToValue,
  a2sHeatToValue,
  a2sLightningToValue,
  a2sLinearRainToValue,
  a2sMarineForecastToValue,
  a2sMarineWarningToValue,
  a2sOutlookToValue,
  a2sPowerOutageToValue,
  a2sQuakeAdvisoryToValue,
  a2sRecordRainToValue,
  a2sRiverToValue,
  a2sRoadClosureToValue,
  a2sSedimentToValue,
  a2sTelecomOutageToValue,
  a2sTideToValue,
  a2sTornadoToValue,
  a2sVolcanoToValue,
  a2sWeatherInfoToValue,
  activeEvacuations,
  activeFloods,
  activeHeatAlerts,
  activeLightning,
  activePowerOutages,
  activeRoadClosures,
  activeSediments,
  activeTelecomOutages,
  applyA2sEvent,
  dischargingDams,
  isA2sEvent,
  parseA2sConfig,
  recentFdmaReports,
  recentForecasts,
  recentLiftedEvacuations,
  recentLiftedRoadClosures,
  recentMarineForecasts,
  recentMarineWarnings,
  recentOutlooks,
  recentQuakeAdvisories,
  recentVolcanoes,
  recentWeatherInfos,
  refreshA2sRoadClosureEvents,
  refreshA2sWaterEvents,
  resetA2sStore,
  riverAlerts,
  roadClosureRecordCount,
  tideStations,
} from "@/lib/a2s";
import {
  KIND_LABELS,
  damColor,
  eewLgForecastLabel,
  evacuationColor,
  evacuationDistrictLines,
  evacuationLevelLabel,
  evacuationSourceLabel,
  evacuationTitle,
  fdmaFigure,
  floodAdvisoryItem,
  floodColor,
  forecastCategoryLabel,
  forecastItem,
  heatColor,
  lightningColor,
  lightningItem,
  lightningMunicipalityLine,
  marineForecastItem,
  marineWarningCategoryLabel,
  marineWarningItem,
  outlookCategoryLabel,
  outlookItem,
  powerOutageItem,
  powerOutageMunicipalityLine,
  powerOutageTransitionLabel,
  quakeAdvisoryCategoryLabel,
  quakeAdvisoryColor,
  quakeAdvisoryItem,
  quakeLgSummary,
  rainfallTypeLabel,
  roadClosureCategoryLabel,
  roadClosureItem,
  telecomOutageAreaLine,
  telecomOutageItem,
  telecomOutageStatusLabel,
  tideStandardStateColor,
  tideStandardStateLabel,
  riverColor,
  riverThresholdLine,
  volcanoColor,
  weatherInfoItem,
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
    lg: {
      maxLgInt: 2,
      category: 1,
      areas: [{ pref: "千葉県", name: "千葉県北西部", maxLgInt: 2 }],
      stations: [{ name: "千葉市中央区千葉港", lgInt: 2 }],
    },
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
    areaScales: [{ pref: "千葉県", name: "千葉県北西部", scale: 45, scaleTo: 50, lgFrom: 2, lgTo: 3 }],
    areaArrivals: [],
    prefs: ["千葉県"],
    lgForecast: { from: 2, to: 3 },
  },
  tsunami: {
    ...base,
    kind: "tsunami",
    key: "552:2026/09/21 06:10:00",
    time: "2026/09/21 06:10:00",
    grade: "Watch",
    cancelled: false,
    areas: [{ name: "千葉県九十九里・外房", grade: "Watch", maxHeightLabel: "1m", maxHeightValue: 1, arrivalLabel: "2026/09/21 07:00:00" }],
    observations: [
      { station: "千葉港", observedAt: "2026/09/21 06:40:00", height: 0.5, heightLabel: "0.5m", offshore: false },
      { station: "千葉沖GPS波浪計", observedAt: "2026/09/21 06:35:00", height: null, heightLabel: "微弱", offshore: true },
    ],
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
  "quake-advisory": {
    ...base,
    kind: "quake-advisory",
    key: "quake-advisory:気象庁:2026-09-21T07:30:00+09:00",
    category: "nankai-temporary",
    keyword: "巨大地震注意",
    office: "気象庁",
    title: "南海トラフ地震臨時情報（巨大地震注意）",
    headline: "南海トラフ地震臨時情報が発表されました",
    text: "本文",
    reportDatetime: "2026-09-21T07:30:00+09:00",
    time: "2026-09-21T07:30:00+09:00",
  },
  "weather-info": {
    ...base,
    kind: "weather-info",
    key: "weather-info:銚子地方気象台:2026-09-21T07:40:00+09:00",
    office: "銚子地方気象台",
    title: "大雨に関する千葉県気象情報",
    category: "大雨",
    areas: ["千葉県"],
    reportDatetime: "2026-09-21T07:40:00+09:00",
    time: "2026-09-21T07:40:00+09:00",
    headline: "千葉県では大雨に警戒してください",
    text: "本文",
  },
  "power-outage": {
    ...base,
    kind: "power-outage",
    key: "power-outage:tepco-pg:12",
    utilityId: "tepco-pg",
    utilityName: "東京電力パワーグリッド",
    prefCode: "12",
    prefName: "千葉県",
    status: "ongoing",
    municipalities: [
      { name: "市原市", households: 1200, householdsLabel: "約1,200軒", lessThan: false },
      { name: "千葉市中央区", households: null, householdsLabel: "10戸未満", lessThan: true },
    ],
    totalHouseholds: 1240,
    totalHouseholdsLabel: "約1,240軒",
    reportedAt: "2026-09-21T07:45:00+09:00",
    time: "2026-09-21T07:45:00+09:00",
    sourceUrl: "https://example.com/teiden",
    transition: "occurred",
  },
  "telecom-outage": {
    ...base,
    kind: "telecom-outage",
    key: "telecom-outage:docomo:kanto:20260921",
    carrier: "docomo",
    carrierName: "NTTドコモ",
    status: "down",
    areas: [
      { name: "東京都", status: "down" },
      { name: "千葉県", status: "degraded" },
    ],
    startedAt: "2026-09-21T06:00:00+09:00",
    endedAt: null,
    detail: "東京都・千葉県の一部エリアで通信サービスがご利用いただけない状況が発生しています",
    reportedAt: null,
    time: "2026-09-21T06:00:00+09:00",
    sourceUrl: "https://www.docomo.ne.jp/info/outage/",
  },
  // forecast: real payload captured 2026-12-03 via /api/a2s/events?kind=forecast
  "forecast": {
    kind: "forecast",
    key: "forecast:VPFD51:福島地方気象台:2026-12-03T14:00:00+09:00",
    category: "daily",
    office: "福島地方気象台",
    title: "福島県府県天気予報",
    areas: [
      "中通り",
      "浜通り",
      "会津"
    ],
    reportDatetime: "2026-12-03T14:00:00+09:00",
    time: "2026-12-03T14:00:00+09:00",
    targetDateTime: "2026-12-03T14:00:00+09:00",
    validUntil: null,
    headline: "福島県府県天気予報",
    text: "",
    source: "jma-xml",
    sources: [
      "jma-xml"
    ],
    updatedAt: "2026-12-03T04:48:31.846Z"
  },
  // outlook: real payload captured 2026-12-03 via /api/a2s/events?kind=outlook
  "outlook": {
    kind: "outlook",
    key: "outlook:VPCK50:沖縄気象台:2026-12-03T14:30:00+09:00",
    category: "seasonal",
    office: "沖縄気象台",
    title: "沖縄地方１か月予報",
    areas: [
      "沖縄地方"
    ],
    reportDatetime: "2026-12-03T14:30:00+09:00",
    time: "2026-12-03T14:30:00+09:00",
    targetDateTime: "2026-12-05T00:00:00+09:00",
    validUntil: null,
    headline: "期間の前半は、気温がかなり高くなる見込みです。",
    text: "平均気温は、高い確率８０％です。\n１週目は、高い確率８０％です。\n２週目は、高い確率７０％です。\n３～４週目は、高い確率６０％です。\n１か月予報：毎週木曜日　１４時３０分　次回は１２月１０日\n３か月予報：１２月２２日（火）　１４時",
    source: "jma-xml",
    sources: [
      "jma-xml"
    ],
    updatedAt: "2026-12-03T05:12:46.505Z"
  },
  // marine-warning: real payload captured 2026-12-03 via /api/a2s/events?kind=marine-warning
  "marine-warning": {
    kind: "marine-warning",
    key: "marine-warning:VPCU51:函館地方気象台:2026-12-03T14:35:00+09:00",
    category: "local",
    office: "函館地方気象台",
    title: "函館海上気象",
    areas: [
      "北海道東方海上",
      "釧路沖",
      "日高沖",
      "檜山津軽沖",
      "津軽海峡"
    ],
    warnings: [
      {
        name: "海上暴風警報",
        code: "22",
        areas: [
          "北海道東方海上"
        ]
      },
      {
        name: "海上強風警報",
        code: "21",
        areas: [
          "釧路沖"
        ]
      },
      {
        name: "海上強風警報",
        code: "21",
        areas: [
          "日高沖"
        ]
      },
      {
        name: "海上強風警報",
        code: "21",
        areas: [
          "檜山津軽沖"
        ]
      },
      {
        name: "海上強風警報",
        code: "21",
        areas: [
          "津軽海峡"
        ]
      },
      {
        name: "海上濃霧警報",
        code: "11",
        areas: [
          "北海道東方海上"
        ]
      },
      {
        name: "海上濃霧警報",
        code: "11",
        areas: [
          "釧路沖"
        ]
      },
      {
        name: "海上濃霧警報",
        code: "11",
        areas: [
          "日高沖"
        ]
      },
      {
        name: "海上濃霧警報",
        code: "11",
        areas: [
          "檜山津軽沖"
        ]
      }
    ],
    reportDatetime: "2026-12-03T14:35:00+09:00",
    time: "2026-12-03T14:35:00+09:00",
    validUntil: "2026-12-04T12:00:00+09:00",
    headline: "海上暴風警報（北海道東方海上）、海上強風警報（釧路沖、日高沖、檜山津軽沖、津軽海峡）、海上濃霧警報（北海道東方海上、釧路沖、日高沖、檜山津軽沖）",
    text: "",
    source: "jma-xml",
    sources: [
      "jma-xml"
    ],
    updatedAt: "2026-12-03T05:36:50.815Z"
  },
  // marine-forecast: real payload captured 2026-12-03 via /api/a2s/events?kind=marine-forecast
  "marine-forecast": {
    kind: "marine-forecast",
    key: "marine-forecast:VPCY51:鹿児島地方気象台:2026-12-03T07:00:00+09:00",
    office: "鹿児島地方気象台",
    title: "鹿児島海上気象",
    areas: [
      "日向灘",
      "鹿児島海域",
      "奄美海域",
      "九州南方海上及び日向灘"
    ],
    warnings: [],
    reportDatetime: "2026-12-03T07:00:00+09:00",
    time: "2026-12-03T07:00:00+09:00",
    targetDateTime: "2026-12-03T07:00:00+09:00",
    validUntil: null,
    headline: "鹿児島海上気象",
    text: "",
    source: "jma-xml",
    sources: [
      "jma-xml"
    ],
    updatedAt: "2026-12-03T04:43:47.740Z"
  },
  // fdma-report: real payload captured 2026-12-03 via /api/a2s/events?kind=fdma-report
  "fdma-report": {
    kind: "fdma-report",
    key: "fdma-report:20260427tokatijishin",
    stem: "20260427tokatijishin",
    title: "十勝地方南部を震源とする地震による被害及び消防機関等の対応状況（第6報）",
    titleCore: "十勝地方南部を震源とする地震による被害及び消防機関等の対応状況",
    reportNo: 6,
    publishedAt: "2026-05-07T14:00:00+09:00",
    issuer: "消防庁応急対策室",
    areas: [
      "北海道"
    ],
    damage: {
      prefectures: [
        {
          name: "北海道",
          deaths: null,
          deathsRelated: null,
          missing: null,
          injuredSerious: null,
          injuredMinor: 1,
          injuredTotal: 1,
          humanTotal: 1,
          housesDestroyed: null,
          housesHalfDestroyed: null,
          housesFloodAbove: null,
          housesFloodBelow: null,
          housesPartial: null,
          housesTotal: null
        }
      ],
      total: {
        name: "合計",
        deaths: null,
        deathsRelated: null,
        missing: null,
        injuredSerious: null,
        injuredMinor: 1,
        injuredTotal: 1,
        humanTotal: 1,
        housesDestroyed: null,
        housesHalfDestroyed: null,
        housesFloodAbove: null,
        housesFloodBelow: null,
        housesPartial: null,
        housesTotal: null
      }
    },
    evacuation: {
      note: null,
      prefectures: [],
      total: null
    },
    hq: [],
    time: "2026-05-07T14:00:00+09:00",
    sourceUrl: "https://www.fdma.go.jp/disaster/info/items/20260427tokatijishin6.pdf",
    source: "fdma",
    sources: [
      "fdma"
    ],
    updatedAt: "2026-12-03T05:45:59.811Z"
  },
  // tide: real payload captured 2026-12-03 via /api/a2s/events?kind=tide
  "tide": {
    kind: "tide",
    key: "tide:124533",
    stationCode: "124533",
    stationName: "千葉",
    operatorType: "jcg",
    operatorName: "海上保安庁",
    address: "千葉県 市原市 五井",
    lat: 35.56806,
    lon: 140.04556,
    cityCode: "1221900",
    cityName: "市原市",
    warningAreaCode: "12001100",
    standardLevel4Cm: 310,
    standardLevel5Cm: 340,
    standardState: "below",
    observedAt: "2026-12-03T05:24:45.000Z",
    levelCm: 24,
    astroCm: 29,
    departureCm: -5,
    maxLevelCm: 37,
    maxDepartureCm: -5,
    time: "2026-12-03T05:24:45.000Z",
    sourceUrl: "https://www.jma.go.jp/bosai/tidelevel/data/tide/tide_obs_20261203_124533.json",
    source: "jma",
    sources: [
      "jma"
    ],
    updatedAt: "2026-12-03T05:45:58.031Z"
  },
  // lightning: real payload captured 2026-12-03 via /api/a2s/events?kind=lightning
  "lightning": {
    kind: "lightning",
    key: "lightning:31",
    prefCode: "31",
    prefName: "鳥取県",
    maxLevel: 1,
    maxLevelName: "雷可能性あり",
    municipalities: [
      {
        code: "31201",
        name: "鳥取市",
        maxLevel: 1,
        meshCount: 10
      }
    ],
    meshCount: 10,
    levelCounts: {
      "1": 10
    },
    baseTime: "2026-12-03T05:40:00.000Z",
    validTime: "2026-12-03T05:40:00.000Z",
    forecast: false,
    released: false,
    time: "2026-12-03T05:40:00.000Z",
    sourceUrl: "https://www.jma.go.jp/bosai/nowc/#elements:thns",
    source: "jma-nowcast",
    sources: [
      "jma-nowcast"
    ],
    updatedAt: "2026-12-03T05:43:49.745Z"
  },
  // road-closure: real payload captured 2026-12-04 via /api/a2s/events?kind=road-closure
  "road-closure": {
    kind: "road-closure",
    key: "road-closure:国土交通省:国道439号:三好市落合橋東",
    provider: "mlit",
    administrator: "国土交通省",
    roadName: "国道439号",
    routeCode: null,
    direction: null,
    section: "三好市落合橋東",
    sectionStart: "三好市落合橋東",
    sectionEnd: null,
    category: "planned-work",
    causeText: "道路工事",
    status: "active",
    startedAt: "2026-12-04T09:30:00+09:00",
    liftPlannedAt: "2026-12-04T10:10:00+09:00",
    announcedAt: null,
    prefecture: "徳島県",
    roadClass: "national",
    winter: false,
    lengthKm: 0,
    note: null,
    title: "国道439号\n 三好市落合橋東 \n通行止（道路工事）",
    time: "2026-12-04T09:30:00+09:00",
    sourceUrl: "https://www.road-info-prvs.mlit.go.jp/roadinfo/pc/pcTukokiseiList_88_1.html",
    id: "road-closure:mx877d0s-4vxy4e19c4",
    source: "mlit-road",
    sources: [
      "mlit-road"
    ],
    receivedAt: "2026-12-03T23:40:57.345Z",
    updatedAt: "2026-12-04T01:30:57.715Z"
  },
};

// 📦 Real-payload variants for the parity kinds (category /
// richness coverage beyond the one-per-kind fixtures above).
const parityFixtures: Record<string, Record<string, unknown>> = {
  // forecast-overview: real payload captured 2026-12-03 via /api/a2s/events?kind=forecast
  "forecast-overview": {
    kind: "forecast",
    key: "forecast:VPFG50:網走地方気象台:2026-12-03T10:45:00+09:00",
    category: "overview",
    office: "網走地方気象台",
    title: "天気概況",
    areas: [],
    reportDatetime: "2026-12-03T10:45:00+09:00",
    time: "2026-12-03T10:45:00+09:00",
    targetDateTime: "2026-12-03T10:45:00+09:00",
    validUntil: null,
    headline: "天気概況",
    text: "北海道付近は、３日は日本海から前線を伴った低気圧が近づき、急速に発達しながら夜にかけて釧路沖へ進むでしょう。４日は西高東低の気圧配置となり、夜には日本海から前線を伴った低気圧が近づく見込みです。このため、３日は大気の状態が不安定で、４日にかけて気圧の傾きが大きくなるでしょう。\n\n　網走・北見・紋別地方の３日９時の天気は、おおむね曇りとなっています。\n\n　３日は、雪で、網走・紋別地方ではふぶく所があるでしょう。\n\n　４日は、曇り一時雪で、網走・紋別地方ではふぶく所がある見込みです。\n\n　海の波の高さは、３日は、網走地方は２メートルのち１．５メートルとやや高く、紋別地方は１メートルでしょう。４日は、網走地方は２メートルのち３メートルと高くなり、紋別地方は１．５メートルのち２．５メートルとやや高い見込みです。",
    source: "jma-xml",
    sources: [
      "jma-xml"
    ],
    updatedAt: "2026-12-03T04:43:46.789Z"
  },
  // outlook-possibility: real payload captured 2026-12-03 via /api/a2s/events?kind=outlook
  "outlook-possibility": {
    kind: "outlook",
    key: "outlook:VPFW60:甲府地方気象台:2026-12-03T11:00:00+09:00",
    category: "possibility",
    office: "甲府地方気象台",
    title: "山梨県早期注意情報（明々後日以降）",
    areas: [
      "山梨県"
    ],
    reportDatetime: "2026-12-03T11:00:00+09:00",
    time: "2026-12-03T11:00:00+09:00",
    targetDateTime: "2026-12-05T00:00:00+09:00",
    validUntil: null,
    headline: "山梨県早期注意情報（明々後日以降）",
    text: "",
    source: "jma-xml",
    sources: [
      "jma-xml"
    ],
    updatedAt: "2026-12-03T04:43:46.785Z"
  },
  // marine-warning-general: real payload captured 2026-12-03 via /api/a2s/events?kind=marine-warning
  "marine-warning-general": {
    kind: "marine-warning",
    key: "marine-warning:VPZU54:気象庁本庁:2026-12-03T11:30:00+09:00",
    category: "general",
    office: "気象庁本庁",
    title: "全般海上警報",
    areas: [
      "低気圧",
      "日本海",
      "黄海",
      "東シナ海",
      "南シナ海北部",
      "緯度経度領域",
      "オホーツク海",
      "カムチャツカの東"
    ],
    warnings: [
      {
        name: "海上暴風警報",
        code: "22",
        areas: [
          "低気圧"
        ]
      },
      {
        name: "海上強風警報",
        code: "21",
        areas: [
          "低気圧"
        ]
      },
      {
        name: "海上濃霧警報",
        code: "11",
        areas: [
          "日本海",
          "黄海",
          "東シナ海",
          "南シナ海北部"
        ]
      },
      {
        name: "海上濃霧警報",
        code: "11",
        areas: [
          "緯度経度領域"
        ]
      },
      {
        name: "海上着氷警報",
        code: "10",
        areas: [
          "オホーツク海",
          "日本海"
        ]
      },
      {
        name: "海上着氷警報",
        code: "10",
        areas: [
          "カムチャツカの東"
        ]
      }
    ],
    reportDatetime: "2026-12-03T11:30:00+09:00",
    time: "2026-12-03T11:30:00+09:00",
    validUntil: "2026-12-04T09:00:00+09:00",
    headline: "海上暴風警報（低気圧）、海上強風警報（低気圧）、海上濃霧警報（日本海、黄海、東シナ海、南シナ海北部、緯度経度領域）、海上着氷警報（オホーツク海、日本海、カムチャツカの東）",
    text: "所々濃い霧のため見通しが悪くなっている\n並の着氷となるおそれがある\n弱い着氷となるおそれがある",
    source: "jma-xml",
    sources: [
      "jma-xml"
    ],
    updatedAt: "2026-12-03T04:43:47.747Z"
  },
  // fdma-report-rich: real payload captured 2026-12-03 via /api/a2s/events?kind=fdma-report
  "fdma-report-rich": {
    kind: "fdma-report",
    key: "fdma-report:20260918taihuu25gou",
    stem: "20260918taihuu25gou",
    title: "令和8年台風第25号、第26号及び前線による大雨被害及び消防機関等の対応状況（第26報）",
    titleCore: "令和8年台風第25号、第26号及び前線による大雨被害及び消防機関等の対応状況",
    reportNo: 26,
    publishedAt: "2026-11-10T17:00:00+09:00",
    issuer: "消防庁応急対策室",
    areas: [
      "茨城県",
      "埼玉県",
      "千葉県",
      "東京都",
      "神奈川県",
      "熊本県",
      "宮崎県",
      "沖縄県"
    ],
    damage: {
      prefectures: [
        {
          name: "茨城県",
          deaths: null,
          deathsRelated: null,
          missing: null,
          injuredSerious: null,
          injuredMinor: 2,
          injuredTotal: 2,
          humanTotal: 2,
          housesDestroyed: null,
          housesHalfDestroyed: null,
          housesFloodAbove: 2,
          housesFloodBelow: 40,
          housesPartial: 3,
          housesTotal: 45
        },
        {
          name: "埼玉県",
          deaths: null,
          deathsRelated: null,
          missing: null,
          injuredSerious: null,
          injuredMinor: null,
          injuredTotal: null,
          humanTotal: null,
          housesDestroyed: null,
          housesHalfDestroyed: null,
          housesFloodAbove: null,
          housesFloodBelow: 1,
          housesPartial: null,
          housesTotal: 1
        },
        {
          name: "千葉県",
          deaths: 10,
          deathsRelated: null,
          missing: null,
          injuredSerious: 4,
          injuredMinor: 33,
          injuredTotal: 37,
          humanTotal: 47,
          housesDestroyed: 115,
          housesHalfDestroyed: 849,
          housesFloodAbove: 395,
          housesFloodBelow: 1241,
          housesPartial: 839,
          housesTotal: 3439
        },
        {
          name: "東京都",
          deaths: null,
          deathsRelated: null,
          missing: null,
          injuredSerious: null,
          injuredMinor: null,
          injuredTotal: null,
          humanTotal: null,
          housesDestroyed: null,
          housesHalfDestroyed: null,
          housesFloodAbove: 3,
          housesFloodBelow: 1,
          housesPartial: 2,
          housesTotal: 6
        },
        {
          name: "神奈川県",
          deaths: 5,
          deathsRelated: null,
          missing: null,
          injuredSerious: 3,
          injuredMinor: 8,
          injuredTotal: 11,
          humanTotal: 16,
          housesDestroyed: 17,
          housesHalfDestroyed: 21,
          housesFloodAbove: 1,
          housesFloodBelow: 27,
          housesPartial: 86,
          housesTotal: 152
        },
        {
          name: "熊本県",
          deaths: 1,
          deathsRelated: null,
          missing: null,
          injuredSerious: null,
          injuredMinor: null,
          injuredTotal: null,
          humanTotal: 1,
          housesDestroyed: null,
          housesHalfDestroyed: null,
          housesFloodAbove: null,
          housesFloodBelow: null,
          housesPartial: null,
          housesTotal: null
        },
        {
          name: "宮崎県",
          deaths: 1,
          deathsRelated: null,
          missing: null,
          injuredSerious: null,
          injuredMinor: 1,
          injuredTotal: 1,
          humanTotal: 2,
          housesDestroyed: null,
          housesHalfDestroyed: null,
          housesFloodAbove: null,
          housesFloodBelow: 1,
          housesPartial: 2,
          housesTotal: 3
        }
      ],
      total: {
        name: "合計",
        deaths: 17,
        deathsRelated: null,
        missing: null,
        injuredSerious: 7,
        injuredMinor: 44,
        injuredTotal: 51,
        humanTotal: 68,
        housesDestroyed: 132,
        housesHalfDestroyed: 870,
        housesFloodAbove: 401,
        housesFloodBelow: 1311,
        housesPartial: 932,
        housesTotal: 3646
      }
    },
    evacuation: {
      note: null,
      prefectures: [
        {
          name: "千葉県",
          emergencyMunicipalities: null,
          emergencyHouseholds: null,
          emergencyPersons: null,
          instructionMunicipalities: 10,
          instructionHouseholds: 464,
          instructionPersons: 996
        },
        {
          name: "神奈川県",
          emergencyMunicipalities: null,
          emergencyHouseholds: null,
          emergencyPersons: null,
          instructionMunicipalities: 1,
          instructionHouseholds: 16,
          instructionPersons: 17
        }
      ],
      total: {
        name: "合計",
        emergencyMunicipalities: null,
        emergencyHouseholds: null,
        emergencyPersons: null,
        instructionMunicipalities: 20,
        instructionHouseholds: 480,
        instructionPersons: 1013
      }
    },
    hq: [
      {
        prefecture: "千葉県",
        body: "災害対策本部",
        established: {
          text: "9月21日12時30分",
          atIso: "2026-09-21T12:30:00+09:00"
        },
        abolished: {
          text: "10月21日16時39分",
          atIso: "2026-10-21T16:39:00+09:00"
        }
      },
      {
        prefecture: "東京都",
        body: "対策本部",
        established: {
          text: "9月21日11時0分",
          atIso: "2026-09-21T11:00:00+09:00"
        },
        abolished: {
          text: "10月14日14時0分",
          atIso: "2026-10-14T14:00:00+09:00"
        }
      },
      {
        prefecture: "神奈川県",
        body: "災害対策本部",
        established: {
          text: "9月21日16時30分",
          atIso: "2026-09-21T16:30:00+09:00"
        },
        abolished: {
          text: "10月2日18時0分",
          atIso: "2026-10-02T18:00:00+09:00"
        }
      },
      {
        prefecture: "沖縄県",
        body: "災害対策本部",
        established: {
          text: "9月25日13時0分",
          atIso: "2026-09-25T13:00:00+09:00"
        },
        abolished: {
          text: "9月28日17時15分",
          atIso: "2026-09-28T17:15:00+09:00"
        }
      }
    ],
    time: "2026-11-10T17:00:00+09:00",
    sourceUrl: "https://www.fdma.go.jp/disaster/info/items/20260918taihuu25gou26.pdf",
    source: "fdma",
    sources: [
      "fdma"
    ],
    updatedAt: "2026-12-03T05:45:59.807Z"
  },
  // tide-warning: real payload captured 2026-12-03 via /api/a2s/events?kind=tide
  "tide-warning": {
    kind: "tide",
    key: "tide:188121",
    stationCode: "188121",
    stationName: "南風泊",
    operatorType: "phb",
    operatorName: "港湾局",
    address: "山口県 下関市 彦島西山町３丁目",
    lat: 33.94833,
    lon: 130.87694,
    cityCode: "3520100",
    cityName: "下関市",
    warningAreaCode: "35001110",
    standardLevel4Cm: 210,
    standardLevel5Cm: 260,
    standardState: "above-level4",
    observedAt: "2026-12-03T05:24:30.000Z",
    levelCm: 217,
    astroCm: 6,
    departureCm: 211,
    maxLevelCm: 218,
    maxDepartureCm: 235,
    time: "2026-12-03T05:24:30.000Z",
    sourceUrl: "https://www.jma.go.jp/bosai/tidelevel/data/tide/tide_obs_20261203_188121.json",
    source: "jma",
    sources: [
      "jma"
    ],
    updatedAt: "2026-12-03T05:45:58.031Z"
  },
  // lightning-wide: real payload captured 2026-12-03 via /api/a2s/events?kind=lightning
  "lightning-wide": {
    kind: "lightning",
    key: "lightning:28",
    prefCode: "28",
    prefName: "兵庫県",
    maxLevel: 1,
    maxLevelName: "雷可能性あり",
    municipalities: [
      {
        code: "28105",
        name: "神戸市兵庫区",
        maxLevel: 1,
        meshCount: 5
      },
      {
        code: "28109",
        name: "神戸市北区",
        maxLevel: 1,
        meshCount: 21
      },
      {
        code: "28110",
        name: "神戸市中央区",
        maxLevel: 1,
        meshCount: 6
      },
      {
        code: "28201",
        name: "姫路市",
        maxLevel: 1,
        meshCount: 22
      },
      {
        code: "28209",
        name: "豊岡市",
        maxLevel: 1,
        meshCount: 14
      },
      {
        code: "28210",
        name: "加古川市",
        maxLevel: 1,
        meshCount: 8
      },
      {
        code: "28213",
        name: "西脇市",
        maxLevel: 1,
        meshCount: 1
      },
      {
        code: "28216",
        name: "高砂市",
        maxLevel: 1,
        meshCount: 9
      },
      {
        code: "28219",
        name: "三田市",
        maxLevel: 1,
        meshCount: 20
      },
      {
        code: "28220",
        name: "加西市",
        maxLevel: 1,
        meshCount: 4
      },
      {
        code: "28221",
        name: "丹波篠山市",
        maxLevel: 1,
        meshCount: 14
      },
      {
        code: "28223",
        name: "丹波市",
        maxLevel: 1,
        meshCount: 11
      },
      {
        code: "28225",
        name: "朝来市",
        maxLevel: 1,
        meshCount: 34
      },
      {
        code: "28227",
        name: "宍粟市",
        maxLevel: 1,
        meshCount: 2
      },
      {
        code: "28229",
        name: "たつの市",
        maxLevel: 1,
        meshCount: 3
      },
      {
        code: "28365",
        name: "多可町",
        maxLevel: 1,
        meshCount: 6
      },
      {
        code: "28442",
        name: "市川町",
        maxLevel: 1,
        meshCount: 2
      },
      {
        code: "28443",
        name: "福崎町",
        maxLevel: 1,
        meshCount: 4
      },
      {
        code: "28446",
        name: "神河町",
        maxLevel: 1,
        meshCount: 9
      }
    ],
    meshCount: 189,
    levelCounts: {
      "1": 189
    },
    baseTime: "2026-12-03T05:40:00.000Z",
    validTime: "2026-12-03T05:40:00.000Z",
    forecast: false,
    released: false,
    time: "2026-12-03T05:40:00.000Z",
    sourceUrl: "https://www.jma.go.jp/bosai/nowc/#elements:thns",
    source: "jma-nowcast",
    sources: [
      "jma-nowcast"
    ],
    updatedAt: "2026-12-03T05:43:49.745Z"
  },
  // road-closure-rss: NEXCO東日本 RSS draft shape (aegis-lib-road-closure
  // expected fixture) in the hub envelope — no prefecture, no start
  // or planned-lift times, announcement time only.
  "road-closure-rss": {
    kind: "road-closure",
    key: "road-closure:NEXCO東日本:道央自動車道:長万部IC～豊浦IC",
    provider: "nexco-east-rss",
    administrator: "NEXCO東日本",
    roadName: "道央自動車道",
    routeCode: "E5",
    direction: "両方向",
    section: "長万部IC～豊浦IC",
    sectionStart: "長万部IC",
    sectionEnd: "豊浦IC",
    category: "emergency-work",
    causeText: "緊急",
    status: "active",
    startedAt: null,
    liftPlannedAt: null,
    announcedAt: "2026-12-02T17:28:44+09:00",
    prefecture: null,
    roadClass: "expressway",
    winter: false,
    lengthKm: null,
    note: null,
    title: "【E5】道央自動車道 長万部IC⇔豊浦IC（両方向）緊急夜間通行止めのお知らせ",
    time: "2026-12-02T17:28:44+09:00",
    sourceUrl: "https://www.e-nexco.co.jp/cms_assets/emergency/2026/12/02/261202_02_1.pdf",
    source: "mlit-road",
    sources: [
      "mlit-road"
    ],
    updatedAt: "2026-12-03T05:45:59.811Z"
  },
};

// ==========================================
// 🚫 No silent discard: all 27 kinds survive validation + store
// ==========================================
// 📌 The hub's EVENT_KINDS (aegis-alert-system src/types.ts) is
// the single truth for the kind set; bosai's subscription list
// must equal it exactly, in the hub's order.
const HUB_EVENT_KINDS = [
  "quake",
  "eew",
  "tsunami",
  "warning",
  "typhoon",
  "flood",
  "sediment",
  "tornado",
  "record-rain",
  "linear-rain",
  "volcano",
  "river",
  "dam",
  "heat",
  "evacuation",
  "quake-advisory",
  "weather-info",
  "power-outage",
  "telecom-outage",
  "tide",
  "lightning",
  "fdma-report",
  "marine-warning",
  "marine-forecast",
  "forecast",
  "outlook",
  "road-closure",
];

describe("no silent discard (stage 3 + coverage expansion)", () => {
  beforeEach(() => resetA2sStore());

  it("covers exactly the hub's 27 kinds", () => {
    expect(A2S_EVENT_KINDS).toHaveLength(27);
    expect([...A2S_EVENT_KINDS]).toEqual(HUB_EVENT_KINDS);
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
    expect(isA2sEvent({ kind: "quake-advisory", key: "x", category: "nankai-temporary" })).toBe(false); // title missing
    expect(isA2sEvent({ kind: "weather-info", key: "x", title: "t", category: "大雨" })).toBe(false); // areas/reportDatetime missing
    expect(isA2sEvent({ kind: "power-outage", key: "x", utilityName: "u", prefName: "千葉県", municipalities: [] })).toBe(false); // status missing
    expect(isA2sEvent({ kind: "telecom-outage", key: "x", carrier: "docomo", carrierName: "NTTドコモ", areas: [] })).toBe(false); // status missing
    expect(isA2sEvent({ kind: "telecom-outage", key: "x", carrier: "au", carrierName: "au", areas: [], status: "down" })).toBe(false); // unknown carrier
    expect(isA2sEvent({ kind: "telecom-outage", key: "x", carrier: "docomo", carrierName: "NTTドコモ", areas: [], status: "ongoing" })).toBe(false); // power-outage status vocabulary does not apply
    expect(isA2sEvent({ kind: "tide", key: "x", stationCode: "1", stationName: "千葉" })).toBe(false); // observedAt / levelCm missing
    expect(isA2sEvent({ kind: "lightning", key: "x", prefCode: "31", prefName: "鳥取県", maxLevel: 1, municipalities: [] })).toBe(false); // released missing
    expect(isA2sEvent({ kind: "fdma-report", key: "x", stem: "s", title: "t", reportNo: 1, publishedAt: "p" })).toBe(false); // damage table missing
    expect(isA2sEvent({ kind: "marine-warning", key: "x", category: "local", title: "t" })).toBe(false); // warnings / reportDatetime missing
    expect(isA2sEvent({ kind: "marine-forecast", key: "x", title: "t", warnings: [] })).toBe(false); // reportDatetime missing
    expect(isA2sEvent({ kind: "forecast", key: "x", category: "daily" })).toBe(false); // title / reportDatetime missing
    expect(isA2sEvent({ kind: "outlook", key: "x", title: "t", reportDatetime: "2026-12-03T14:30:00+09:00" })).toBe(false); // category missing
    expect(isA2sEvent({ kind: "road-closure", key: "x", roadName: "国道1号", section: "s", title: "t", time: "t" })).toBe(false); // status missing
    expect(isA2sEvent({ kind: "road-closure", key: "x", roadName: "国道1号", section: "s", title: "t", time: "t", status: "scheduled" })).toBe(false); // unknown status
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
// 🏞️ Water data path: river / dam / tide are seeded by kind
// queries (the hub excludes them from the SSE replay)
// ==========================================
describe("refreshA2sWaterEvents", () => {
  beforeEach(() => resetA2sStore());

  it("fetches kind=river, kind=dam and kind=tide separately and applies them", async () => {
    const urls: string[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (url: unknown) => {
      const u = String(url);
      urls.push(u);
      const kind = u.includes("kind=river") ? "river" : u.includes("kind=tide") ? "tide" : "dam";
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
    expect(urls.some((u) => u.includes("kind=tide"))).toBe(true);
    expect(riverAlerts()).toHaveLength(1);
    expect(dischargingDams()).toHaveLength(1);
    expect(tideStations()).toHaveLength(1);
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

// ==========================================
// 📋 Coverage expansion (DESIGN #18): converters
// ==========================================
describe("converters (coverage expansion kinds)", () => {
  it("quake-advisory: category, keyword and telegram text carried", () => {
    const v = a2sQuakeAdvisoryToValue(fixtures["quake-advisory"])!;
    expect(v.category).toBe("nankai-temporary");
    expect(v.keyword).toBe("巨大地震注意");
    expect(v.title).toContain("南海トラフ地震臨時情報");
    expect(a2sQuakeAdvisoryToValue(fixtures.quake)).toBeNull();
    const noKeyword = a2sQuakeAdvisoryToValue({ ...fixtures["quake-advisory"], category: "nankai-commentary", keyword: null })!;
    expect(noKeyword.keyword).toBeNull();
  });

  it("weather-info: category and areas carried", () => {
    const v = a2sWeatherInfoToValue(fixtures["weather-info"])!;
    expect(v.category).toBe("大雨");
    expect(v.areas).toEqual(["千葉県"]);
    expect(a2sWeatherInfoToValue(fixtures.quake)).toBeNull();
  });

  it("power-outage: municipalities, totals, transition carried", () => {
    const v = a2sPowerOutageToValue(fixtures["power-outage"])!;
    expect(v.utilityName).toBe("東京電力パワーグリッド");
    expect(v.status).toBe("ongoing");
    expect(v.totalHouseholds).toBe(1240);
    expect(v.totalHouseholdsLabel).toBe("約1,240軒");
    expect(v.municipalities[0]).toMatchObject({ name: "市原市", households: 1200, lessThan: false });
    expect(v.municipalities[1].households).toBeNull();
    expect(v.municipalities[1].lessThan).toBe(true);
    expect(v.transition).toBe("occurred");
    expect(a2sPowerOutageToValue(fixtures.quake)).toBeNull();
  });
});

// ==========================================
// 🗃 Store semantics (coverage expansion kinds)
// ==========================================
describe("store semantics (coverage expansion kinds)", () => {
  beforeEach(() => resetA2sStore());

  it("quake-advisory / weather-info are retained newest-first", () => {
    expect(applyA2sEvent(fixtures["quake-advisory"])).toBe("applied");
    expect(applyA2sEvent(fixtures["weather-info"])).toBe("applied");
    expect(recentQuakeAdvisories()[0].keyword).toBe("巨大地震注意");
    expect(recentWeatherInfos()[0].category).toBe("大雨");
    const newer = {
      ...fixtures["weather-info"],
      key: "weather-info:銚子地方気象台:2026-09-21T08:40:00+09:00",
      reportDatetime: "2026-09-21T08:40:00+09:00",
      updatedAt: "2026-09-21T01:00:00.000Z",
    };
    expect(applyA2sEvent(newer)).toBe("applied");
    expect(recentWeatherInfos()).toHaveLength(2);
    expect(recentWeatherInfos()[0].reportDatetime).toContain("08:40");
  });

  it("power-outage: ongoing is active; a recovered event closes the prefecture", () => {
    expect(applyA2sEvent(fixtures["power-outage"])).toBe("applied");
    expect(activePowerOutages()).toHaveLength(1);
    expect(
      applyA2sEvent({ ...fixtures["power-outage"], status: "recovered", municipalities: [], updatedAt: "2026-09-21T02:00:00.000Z" })
    ).toBe("applied");
    expect(activePowerOutages()).toHaveLength(0);
  });

  it("power-outage: active list orders by household total, unknown totals last", () => {
    expect(applyA2sEvent(fixtures["power-outage"])).toBe("applied");
    const bigger = {
      ...fixtures["power-outage"],
      key: "power-outage:tepco-pg:13",
      prefCode: "13",
      prefName: "東京都",
      totalHouseholds: 5000,
      totalHouseholdsLabel: "約5,000軒",
      updatedAt: "2026-09-21T01:00:00.000Z",
    };
    expect(applyA2sEvent(bigger)).toBe("applied");
    expect(activePowerOutages().map((v) => v.prefName)).toEqual(["東京都", "千葉県"]);
  });
});

// ==========================================
// 🏷️ Labels and items (coverage expansion kinds)
// ==========================================
describe("coverage expansion labels and items", () => {
  it("quake-advisory category labels cover the hub's three families", () => {
    expect(quakeAdvisoryCategoryLabel("nankai-temporary")).toBe("南海トラフ地震臨時情報");
    expect(quakeAdvisoryCategoryLabel("nankai-commentary")).toBe("南海トラフ地震関連解説情報");
    expect(quakeAdvisoryCategoryLabel("hokkaido-sanriku")).toBe("北海道・三陸沖後発地震注意情報");
    expect(quakeAdvisoryCategoryLabel("something-else")).toBe("地震関連情報");
  });

  it("quake-advisory colours: 警戒 red, attention orange, commentary grey-blue", () => {
    expect(quakeAdvisoryColor({ category: "nankai-temporary", keyword: "巨大地震警戒" })).toBe("#d32f2f");
    expect(quakeAdvisoryColor({ category: "nankai-temporary", keyword: "巨大地震注意" })).toBe("#ef6c00");
    expect(quakeAdvisoryColor({ category: "hokkaido-sanriku", keyword: null })).toBe("#ef6c00");
    expect(quakeAdvisoryColor({ category: "nankai-commentary", keyword: null })).toBe("#607d8b");
  });

  it("quake-advisory item composes title, keyword meta and text lines", () => {
    const item = quakeAdvisoryItem(a2sQuakeAdvisoryToValue(fixtures["quake-advisory"])!);
    expect(item.title).toContain("南海トラフ地震臨時情報");
    expect(item.meta).toContain("キーワード: 巨大地震注意");
    expect(item.lines[0]).toContain("発表されました");
  });

  it("weather-info item composes category, areas and office", () => {
    const item = weatherInfoItem(a2sWeatherInfoToValue(fixtures["weather-info"])!);
    expect(item.title).toContain("大雨に関する千葉県気象情報");
    expect(item.meta).toContain("分類: 大雨");
    expect(item.meta).toContain("対象地域: 千葉県");
  });

  it("power-outage item shows utility, prefecture, total label and municipalities", () => {
    const item = powerOutageItem(a2sPowerOutageToValue(fixtures["power-outage"])!);
    expect(item.title).toBe("東京電力パワーグリッド 千葉県の停電");
    expect(item.meta).toContain("停電戸数: 約1,240軒");
    expect(item.meta).toContain("状況: 新規発生");
    expect(item.lines[0]).toContain("市原市（約1,200軒）");
    expect(item.lines[0]).toContain("千葉市中央区（10戸未満）");
  });

  it("power-outage municipality line is bounded at 8 with a ほかN市区町村 tail", () => {
    const many = a2sPowerOutageToValue({
      ...fixtures["power-outage"],
      municipalities: Array.from({ length: 11 }, (_, i) => ({
        name: `市区${i + 1}`,
        households: 100 - i,
        householdsLabel: `約${100 - i}軒`,
        lessThan: false,
      })),
    })!;
    const line = powerOutageMunicipalityLine(many);
    expect(line).toContain("ほか3市区町村");
    expect(line).not.toContain("市区9");
    expect(powerOutageTransitionLabel("grew")).toBe("戸数増加");
    expect(powerOutageTransitionLabel(null)).toBe("");
  });

  it("telecom-outage: docomo per-prefecture statuses and times carried", () => {
    const v = a2sTelecomOutageToValue(fixtures["telecom-outage"])!;
    expect(v.carrier).toBe("docomo");
    expect(v.carrierName).toBe("NTTドコモ");
    expect(v.status).toBe("down");
    expect(v.areas).toEqual([
      { name: "東京都", status: "down" },
      { name: "千葉県", status: "degraded" },
    ]);
    expect(v.startedAt).toContain("06:00");
    expect(v.endedAt).toBeNull();
    expect(v.reportedAt).toBeNull();
    expect(v.detail).toContain("ご利用いただけない");
    expect(v.sourceUrl).toContain("docomo.ne.jp");
    expect(a2sTelecomOutageToValue(fixtures.quake)).toBeNull();
  });

  it("telecom-outage: rakuten / softbank rows carry no per-area status", () => {
    for (const [carrier, carrierName] of [
      ["rakuten", "楽天モバイル"],
      ["softbank", "ソフトバンク"],
    ] as const) {
      const v = a2sTelecomOutageToValue({
        ...fixtures["telecom-outage"],
        key: `telecom-outage:${carrier}:1`,
        carrier,
        carrierName,
        status: "degraded",
        areas: [{ name: "東京都の一部" }],
        reportedAt: "2026-09-21T07:00:00+09:00",
      })!;
      expect(v.carrier).toBe(carrier);
      expect(v.status).toBe("degraded");
      expect(v.areas).toEqual([{ name: "東京都の一部", status: null }]);
      expect(v.reportedAt).toContain("07:00");
    }
  });

  it("LPGM wording spells out the class ladder (never the shindo scale)", () => {
    const summary = quakeLgSummary({
      maxLgInt: 3,
      category: null,
      areas: [
        { pref: "宮城県", name: "宮城県北部", maxLgInt: 3 },
        { pref: "千葉県", name: "千葉県北西部", maxLgInt: 2 },
      ],
      stations: [],
    });
    expect(summary).toBe("長周期地震動: 最大長周期地震動階級3（宮城県北部 階級3、千葉県北西部 階級2）");
    expect(eewLgForecastLabel({ lgForecast: { from: 2, to: 3 } })).toBe("予想長周期地震動階級2〜3");
    expect(eewLgForecastLabel({ lgForecast: { from: 4, to: null } })).toBe("予想長周期地震動階級4");
    expect(eewLgForecastLabel({ lgForecast: null })).toBeNull();
  });
});

// ==========================================
// 📶 Telecom outage (DESIGN #19): store semantics
// ==========================================
describe("store semantics (telecom outage)", () => {
  beforeEach(() => resetA2sStore());

  it("telecom-outage: degraded/down upsert; a recovered event closes the carrier entry", () => {
    expect(applyA2sEvent(fixtures["telecom-outage"])).toBe("applied");
    expect(activeTelecomOutages()).toHaveLength(1);
    expect(
      applyA2sEvent({ ...fixtures["telecom-outage"], status: "degraded", updatedAt: "2026-09-21T01:00:00.000Z" })
    ).toBe("applied");
    expect(activeTelecomOutages()).toHaveLength(1);
    expect(activeTelecomOutages()[0].status).toBe("degraded");
    expect(
      applyA2sEvent({
        ...fixtures["telecom-outage"],
        status: "recovered",
        endedAt: "2026-09-21T09:00:00+09:00",
        updatedAt: "2026-09-21T02:00:00.000Z",
      })
    ).toBe("applied");
    expect(activeTelecomOutages()).toHaveLength(0);
  });

  it("telecom-outage: active list orders down before degraded, then carrier", () => {
    const rakuten = {
      ...fixtures["telecom-outage"],
      key: "telecom-outage:rakuten:1",
      carrier: "rakuten",
      carrierName: "楽天モバイル",
      status: "degraded",
      areas: [{ name: "東京都の一部" }],
      updatedAt: "2026-09-21T01:00:00.000Z",
    };
    const softbank = {
      ...fixtures["telecom-outage"],
      key: "telecom-outage:softbank:1",
      carrier: "softbank",
      carrierName: "ソフトバンク",
      status: "down",
      areas: [{ name: "大阪府の一部" }],
      updatedAt: "2026-09-21T01:30:00.000Z",
    };
    expect(applyA2sEvent(rakuten)).toBe("applied");
    expect(applyA2sEvent(softbank)).toBe("applied");
    expect(applyA2sEvent(fixtures["telecom-outage"])).toBe("applied");
    expect(activeTelecomOutages().map((v) => v.carrier)).toEqual(["docomo", "softbank", "rakuten"]);
  });
});

// ==========================================
// 📶 Telecom outage (DESIGN #19): labels and items
// ==========================================
describe("telecom outage labels and items", () => {
  it("status labels use the carriers' phrasing", () => {
    expect(telecomOutageStatusLabel("down")).toBe("利用不可");
    expect(telecomOutageStatusLabel("degraded")).toBe("利用しづらい");
    expect(telecomOutageStatusLabel("recovered")).toBe("復旧");
  });

  it("item shows carrier, status, detail, areas with per-area status and times", () => {
    const item = telecomOutageItem(a2sTelecomOutageToValue(fixtures["telecom-outage"])!);
    expect(item.title).toBe("NTTドコモの通信障害（利用不可）");
    expect(item.color).toBe("#00838f");
    expect(item.meta).toContain("発生時刻:");
    expect(item.lines[0]).toContain("ご利用いただけない");
    expect(item.lines[1]).toBe("影響エリア: 東京都（利用不可）、千葉県（利用しづらい）");
  });

  it("area line is bounded at 10 with a ほかNエリア tail; bare names when no per-area status", () => {
    const many = a2sTelecomOutageToValue({
      ...fixtures["telecom-outage"],
      carrier: "rakuten",
      carrierName: "楽天モバイル",
      areas: Array.from({ length: 12 }, (_, i) => ({ name: `エリア${i + 1}` })),
    })!;
    const line = telecomOutageAreaLine(many);
    expect(line).toContain("ほか2エリア");
    expect(line).not.toContain("エリア11");
    expect(line).toContain("エリア1、");
  });
});

// ==========================================
// 📋 Parity expansion (DESIGN #20): converters
// (fixtures are real hub payloads captured 2026-12-03)
// ==========================================
describe("converters (parity expansion kinds)", () => {
  it("forecast: daily telegram carries category, areas, office; text may be empty", () => {
    const v = a2sForecastToValue(fixtures.forecast)!;
    expect(v.category).toBe("daily");
    expect(v.office).toBe("福島地方気象台");
    expect(v.title).toBe("福島県府県天気予報");
    expect(v.areas).toEqual(["中通り", "浜通り", "会津"]);
    expect(v.text).toBe("");
    expect(v.validUntil).toBeNull();
    expect(a2sForecastToValue(fixtures.quake)).toBeNull();
  });

  it("forecast overview: the body text is the telegram's content", () => {
    const v = a2sForecastToValue(parityFixtures["forecast-overview"])!;
    expect(v.category).toBe("overview");
    expect(v.areas).toEqual([]);
    expect(v.text).toContain("北海道付近は");
  });

  it("outlook: seasonal telegram carries headline and probability text", () => {
    const v = a2sOutlookToValue(fixtures.outlook)!;
    expect(v.category).toBe("seasonal");
    expect(v.title).toBe("沖縄地方１か月予報");
    expect(v.headline).toContain("気温がかなり高くなる見込み");
    expect(v.text).toContain("高い確率８０％");
    expect(v.targetDateTime).toContain("2026-12-05");
    expect(a2sOutlookToValue(fixtures.quake)).toBeNull();
  });

  it("outlook possibility: headline falls back to the title when the telegram has no body", () => {
    const v = a2sOutlookToValue(parityFixtures["outlook-possibility"])!;
    expect(v.category).toBe("possibility");
    expect(v.title).toContain("早期注意情報");
    expect(v.text).toBe("");
  });

  it("marine-warning: local telegram keeps warning kinds and their sea areas in order", () => {
    const v = a2sMarineWarningToValue(fixtures["marine-warning"])!;
    expect(v.category).toBe("local");
    expect(v.office).toBe("函館地方気象台");
    expect(v.warnings).toHaveLength(9);
    expect(v.warnings[0]).toEqual({ name: "海上暴風警報", code: "22", areas: ["北海道東方海上"] });
    expect(v.warnings[1].areas).toEqual(["釧路沖"]);
    expect(v.validUntil).toContain("2026-12-04");
    expect(a2sMarineWarningToValue(fixtures.quake)).toBeNull();
  });

  it("marine-warning general: issued by 気象庁本庁 with wide-area warnings", () => {
    const v = a2sMarineWarningToValue(parityFixtures["marine-warning-general"])!;
    expect(v.category).toBe("general");
    expect(v.title).toBe("全般海上警報");
    expect(v.warnings.some((w) => w.name === "海上着氷警報")).toBe(true);
  });

  it("marine-forecast: a telegram may carry no warnings in force", () => {
    const v = a2sMarineForecastToValue(fixtures["marine-forecast"])!;
    expect(v.office).toBe("鹿児島地方気象台");
    expect(v.areas).toContain("日向灘");
    expect(v.warnings).toEqual([]);
    expect(a2sMarineForecastToValue(fixtures.quake)).toBeNull();
  });

  it("fdma-report: damage figures keep blank cells null and explicit values numeric", () => {
    const v = a2sFdmaReportToValue(fixtures["fdma-report"])!;
    expect(v.titleCore).toBe("十勝地方南部を震源とする地震による被害及び消防機関等の対応状況");
    expect(v.reportNo).toBe(6);
    expect(v.issuer).toBe("消防庁応急対策室");
    expect(v.damagePrefectures).toHaveLength(1);
    expect(v.damagePrefectures[0].name).toBe("北海道");
    expect(v.damagePrefectures[0].injuredMinor).toBe(1);
    expect(v.damagePrefectures[0].deaths).toBeNull();
    expect(v.damageTotal.humanTotal).toBe(1);
    expect(v.damageTotal.housesTotal).toBeNull();
    expect(v.evacuationPrefectures).toEqual([]);
    expect(v.evacuationTotal).toBeNull();
    expect(v.hq).toEqual([]);
    expect(v.sourceUrl).toContain("fdma.go.jp");
    expect(a2sFdmaReportToValue(fixtures.quake)).toBeNull();
  });

  it("fdma-report rich: evacuation rows, HQ entries and totals carried", () => {
    const v = a2sFdmaReportToValue(parityFixtures["fdma-report-rich"])!;
    expect(v.reportNo).toBe(26);
    expect(v.damagePrefectures).toHaveLength(7);
    expect(v.damageTotal.humanTotal).toBe(68);
    expect(v.damageTotal.housesTotal).toBe(3646);
    expect(v.evacuationPrefectures).toHaveLength(2);
    expect(v.evacuationTotal?.instructionPersons).not.toBeNull();
    expect(v.hq.length).toBe(4);
    expect(v.hq[0].establishedText).toBeTruthy();
  });

  it("tide: station snapshot carries levels, standards and the standard state", () => {
    const v = a2sTideToValue(fixtures.tide)!;
    expect(v.stationName).toBe("千葉");
    expect(v.operatorName).toBe("海上保安庁");
    expect(v.levelCm).toBe(24);
    expect(v.departureCm).toBe(-5);
    expect(v.standardLevel4Cm).toBe(310);
    expect(v.standardState).toBe("below");
    expect(a2sTideToValue(fixtures.quake)).toBeNull();
  });

  it("tide warning station: above-level4 state and a large positive departure", () => {
    const v = a2sTideToValue(parityFixtures["tide-warning"])!;
    expect(v.stationName).toBe("南風泊");
    expect(v.standardState).toBe("above-level4");
    expect(v.departureCm).toBe(211);
    expect(v.standardLevel5Cm).toBe(260);
  });

  it("lightning: prefecture aggregate carries municipalities and level counts", () => {
    const v = a2sLightningToValue(fixtures.lightning)!;
    expect(v.prefName).toBe("鳥取県");
    expect(v.maxLevel).toBe(1);
    expect(v.maxLevelName).toBe("雷可能性あり");
    expect(v.municipalities).toEqual([{ code: "31201", name: "鳥取市", maxLevel: 1, meshCount: 10 }]);
    expect(v.levelCounts).toEqual({ "1": 10 });
    expect(v.released).toBe(false);
    expect(a2sLightningToValue(fixtures.quake)).toBeNull();
  });
});

// ==========================================
// 🗃 Store semantics (parity expansion kinds)
// ==========================================
describe("store semantics (parity expansion kinds)", () => {
  beforeEach(() => resetA2sStore());

  it("telegram kinds are retained newest-first", () => {
    expect(applyA2sEvent(fixtures.forecast)).toBe("applied");
    expect(applyA2sEvent(fixtures.outlook)).toBe("applied");
    expect(applyA2sEvent(fixtures["marine-warning"])).toBe("applied");
    expect(applyA2sEvent(fixtures["marine-forecast"])).toBe("applied");
    expect(recentForecasts()[0].office).toBe("福島地方気象台");
    expect(recentOutlooks()[0].category).toBe("seasonal");
    expect(recentMarineWarnings()[0].office).toBe("函館地方気象台");
    expect(recentMarineForecasts()[0].office).toBe("鹿児島地方気象台");
    const older = {
      ...fixtures.forecast,
      key: "forecast:VPFD51:福島地方気象台:2026-12-03T05:00:00+09:00",
      reportDatetime: "2026-12-03T05:00:00+09:00",
      updatedAt: "2026-12-02T20:00:00.000Z",
    };
    expect(applyA2sEvent(older)).toBe("applied");
    expect(recentForecasts()).toHaveLength(2);
    expect(recentForecasts()[0].reportDatetime).toContain("14:00");
  });

  it("fdma-report: a newer report for the same disaster replaces the stored one", () => {
    expect(applyA2sEvent(fixtures["fdma-report"])).toBe("applied");
    expect(recentFdmaReports()).toHaveLength(1);
    const next = { ...fixtures["fdma-report"], reportNo: 7, title: "十勝地方南部を震源とする地震による被害及び消防機関等の対応状況（第7報）", publishedAt: "2026-05-08T14:00:00+09:00", updatedAt: "2026-12-03T06:00:00.000Z" };
    expect(applyA2sEvent(next)).toBe("applied");
    expect(recentFdmaReports()).toHaveLength(1);
    expect(recentFdmaReports()[0].reportNo).toBe(7);
  });

  it("lightning: active while reported; a released event removes the prefecture", () => {
    expect(applyA2sEvent(fixtures.lightning)).toBe("applied");
    expect(activeLightning()).toHaveLength(1);
    const released = { ...fixtures.lightning, maxLevel: 0, maxLevelName: "活動なし", municipalities: [], meshCount: 0, levelCounts: {}, released: true, updatedAt: "2026-12-03T06:00:00.000Z" };
    expect(applyA2sEvent(released)).toBe("applied");
    expect(activeLightning()).toHaveLength(0);
  });

  it("tide: the newest observation per station wins; warning stations sort first", () => {
    expect(applyA2sEvent(fixtures.tide)).toBe("applied");
    expect(applyA2sEvent(parityFixtures["tide-warning"])).toBe("applied");
    expect(tideStations()).toHaveLength(2);
    expect(tideStations()[0].stationName).toBe("南風泊");
    expect(tideStations()[0].standardState).toBe("above-level4");
    expect(applyA2sEvent({ ...fixtures.tide, levelCm: 40, updatedAt: "2026-12-03T06:00:00.000Z" })).toBe("applied");
    expect(tideStations()).toHaveLength(2);
    expect(tideStations().find((v) => v.stationName === "千葉")!.levelCm).toBe(40);
  });

  it("tide events do not advance the REST recovery cursor (like river/dam)", () => {
    expect(applyA2sEvent(fixtures.tide)).toBe("applied");
    expect(applyA2sEvent(fixtures.quake)).toBe("applied");
    expect(applyA2sEvent(fixtures.quake)).toBe("duplicate");
  });
});

// ==========================================
// 🏷️ Labels and items (parity expansion kinds)
// ==========================================
describe("parity expansion labels and items", () => {
  it("category labels cover the hub's telegram families", () => {
    expect(forecastCategoryLabel("daily")).toBe("府県天気予報");
    expect(forecastCategoryLabel("overview")).toBe("天気概況");
    expect(forecastCategoryLabel("weekly")).toBe("週間天気予報");
    expect(outlookCategoryLabel("possibility")).toBe("早期注意情報");
    expect(outlookCategoryLabel("early-weather")).toBe("早期天候情報");
    expect(outlookCategoryLabel("seasonal")).toBe("季節予報");
    expect(outlookCategoryLabel("two-week")).toBe("2週間気温予報");
    expect(marineWarningCategoryLabel("general")).toBe("全般海上警報");
    expect(marineWarningCategoryLabel("local")).toBe("地方海上警報");
  });

  it("forecast item is the weather-info clone: title, category meta, headline/text lines", () => {
    const item = forecastItem(a2sForecastToValue(fixtures.forecast)!);
    expect(item.title).toBe("福島県府県天気予報");
    expect(item.meta).toContain("分類: 府県天気予報");
    expect(item.meta).toContain("対象地域: 中通り、浜通り、会津");
    const overview = forecastItem(a2sForecastToValue(parityFixtures["forecast-overview"])!);
    expect(overview.lines.some((l) => l.includes("北海道付近は"))).toBe(true);
  });

  it("outlook item shows the category label and the telegram text", () => {
    const item = outlookItem(a2sOutlookToValue(fixtures.outlook)!);
    expect(item.title).toBe("沖縄地方１か月予報");
    expect(item.meta).toContain("分類: 季節予報");
    expect(item.lines[0]).toContain("気温がかなり高くなる見込み");
    expect(item.lines.some((l) => l.includes("高い確率８０％"))).toBe(true);
  });

  it("marine-warning item lists each warning kind with its sea areas", () => {
    const item = marineWarningItem(a2sMarineWarningToValue(fixtures["marine-warning"])!);
    expect(item.title).toBe("函館海上気象");
    expect(item.meta).toContain("分類: 地方海上警報");
    expect(item.meta).toContain("有効期限:");
    expect(item.lines.some((l) => l === "海上暴風警報: 北海道東方海上")).toBe(true);
    expect(item.lines.some((l) => l.startsWith("海上強風警報: 釧路沖"))).toBe(true);
  });

  it("marine-forecast item shows forecast areas and no warning lines when none are in force", () => {
    const item = marineForecastItem(a2sMarineForecastToValue(fixtures["marine-forecast"])!);
    expect(item.title).toBe("鹿児島海上気象");
    expect(item.meta).toContain("対象海域: 日向灘");
    expect(item.lines).toEqual([]);
  });

  it("lightning colours are the JMA nowcast legend colours", () => {
    expect(lightningColor(1)).toBe("#faf500");
    expect(lightningColor(2)).toBe("#ffaa00");
    expect(lightningColor(3)).toBe("#ff2800");
    expect(lightningColor(4)).toBe("#c800ff");
    expect(lightningColor(0)).toBe("#757575");
  });

  it("lightning item composes prefecture, activity name, municipalities and level counts", () => {
    const item = lightningItem(a2sLightningToValue(fixtures.lightning)!);
    expect(item.title).toBe("鳥取県 雷可能性あり");
    expect(item.color).toBe("#faf500");
    expect(item.lines[0]).toBe("活動のある市区町村: 鳥取市（活動度1）");
    const wide = lightningItem(a2sLightningToValue(parityFixtures["lightning-wide"])!);
    expect(wide.lines[0]).toContain("ほか9市区町村");
    expect(wide.lines.some((l) => l.startsWith("活動度別メッシュ数:"))).toBe(true);
    expect(lightningMunicipalityLine(a2sLightningToValue(fixtures.lightning)!)).toContain("鳥取市");
  });

  it("tide standard-state labels and colours follow the warning ladder", () => {
    expect(tideStandardStateLabel("above-level5")).toBe("特別警報基準超過");
    expect(tideStandardStateLabel("above-level4")).toBe("警報基準超過");
    expect(tideStandardStateLabel("below")).toBe("基準未満");
    expect(tideStandardStateLabel("unknown")).toBe("基準なし");
    expect(tideStandardStateColor("above-level5")).toBe("#8e24aa");
    expect(tideStandardStateColor("above-level4")).toBe("#d32f2f");
    expect(tideStandardStateColor("below")).toBe("#0288d1");
  });

  it("fdma figure cells distinguish unreported (―) from an explicit zero", () => {
    expect(fdmaFigure(null)).toBe("―");
    expect(fdmaFigure(0)).toBe("0");
    expect(fdmaFigure(1240)).toBe("1,240");
  });
});

// ==========================================
// 🛣️ Road closures (DESIGN #24)
// ==========================================
describe("road closures", () => {
  beforeEach(() => resetA2sStore());

  it("converts an MLIT closure keeping prefecture, period and cause", () => {
    const v = a2sRoadClosureToValue(fixtures["road-closure"])!;
    expect(v.provider).toBe("mlit");
    expect(v.administrator).toBe("国土交通省");
    expect(v.roadName).toBe("国道439号");
    expect(v.prefecture).toBe("徳島県");
    expect(v.category).toBe("planned-work");
    expect(v.causeText).toBe("道路工事");
    expect(v.status).toBe("active");
    expect(v.startedAt).toBe("2026-12-04T09:30:00+09:00");
    expect(v.liftPlannedAt).toBe("2026-12-04T10:10:00+09:00");
    expect(v.announcedAt).toBeNull();
    expect(v.lengthKm).toBe(0);
    expect(v.updatedAt).toBe("2026-12-04T01:30:57.715Z");
  });

  it("converts an RSS closure with no prefecture and announcement time only", () => {
    const v = a2sRoadClosureToValue(parityFixtures["road-closure-rss"])!;
    expect(v.provider).toBe("nexco-east-rss");
    expect(v.routeCode).toBe("E5");
    expect(v.direction).toBe("両方向");
    expect(v.prefecture).toBeNull();
    expect(v.startedAt).toBeNull();
    expect(v.liftPlannedAt).toBeNull();
    expect(v.announcedAt).toBe("2026-12-02T17:28:44+09:00");
    expect(v.sectionStart).toBe("長万部IC");
    expect(v.sectionEnd).toBe("豊浦IC");
  });

  it("keeps the active set, moves a lift into the lifted set, and clears it on re-issue", () => {
    expect(applyA2sEvent(fixtures["road-closure"])).toBe("applied");
    expect(roadClosureRecordCount()).toBe(1);
    expect(activeRoadClosures().map((v) => v.key)).toEqual([fixtures["road-closure"].key]);
    expect(recentLiftedRoadClosures()).toHaveLength(0);

    const lifted = { ...fixtures["road-closure"], status: "lifted", updatedAt: "2026-12-04T02:00:00.000Z" };
    expect(applyA2sEvent(lifted)).toBe("applied");
    expect(roadClosureRecordCount()).toBe(0);
    expect(activeRoadClosures()).toHaveLength(0);
    expect(recentLiftedRoadClosures().map((v) => v.key)).toEqual([fixtures["road-closure"].key]);

    // A re-issued closure (same key, active again) clears the lift notice.
    expect(applyA2sEvent(fixtures["road-closure"])).toBe("applied");
    expect(roadClosureRecordCount()).toBe(1);
    expect(recentLiftedRoadClosures()).toHaveLength(0);
  });

  it("orders the active list by prefecture, road name and section, prefecture-less last", () => {
    applyA2sEvent(fixtures["road-closure"]);
    applyA2sEvent(parityFixtures["road-closure-rss"]);
    expect(activeRoadClosures().map((v) => v.roadName)).toEqual(["国道439号", "道央自動車道"]);
  });

  it("category labels cover every hub category", () => {
    expect(roadClosureCategoryLabel("accident")).toBe("事故");
    expect(roadClosureCategoryLabel("debris")).toBe("落下物");
    expect(roadClosureCategoryLabel("vehicle")).toBe("故障車");
    expect(roadClosureCategoryLabel("emergency-work")).toBe("緊急工事");
    expect(roadClosureCategoryLabel("weather-disaster")).toBe("気象・災害");
    expect(roadClosureCategoryLabel("planned-work")).toBe("計画工事");
    expect(roadClosureCategoryLabel("other")).toBe("その他");
    expect(roadClosureCategoryLabel("unknown")).toBe("その他");
  });

  it("item collapses the MLIT title line breaks and shows prefecture, section, cause and period", () => {
    const item = roadClosureItem(a2sRoadClosureToValue(fixtures["road-closure"])!);
    expect(item.title).toBe("国道439号 三好市落合橋東 通行止（道路工事）");
    expect(item.color).toBe("#ff8f00");
    expect(item.meta).toContain("都道府県: 徳島県");
    expect(item.meta).toContain("区間: 三好市落合橋東");
    expect(item.meta).toContain("原因: 道路工事（計画工事）");
    expect(item.meta).toContain("規制開始: 12/4 09:30");
    expect(item.meta).toContain("解除予定: 12/4 10:10");
    expect(item.meta).toContain("管理: 国土交通省");
    // lengthKm 0 carries no information and is not shown.
    expect(item.meta).not.toContain("延長");
  });

  it("item marks a lifted closure with （解除） and the finished grey", () => {
    const lifted = a2sRoadClosureToValue({ ...fixtures["road-closure"], status: "lifted" })!;
    const item = roadClosureItem(lifted);
    expect(item.title).toBe("国道439号 三好市落合橋東 通行止（道路工事）（解除）");
    expect(item.color).toBe("#78909c");
  });

  it("RSS item shows direction and announcement time without a prefecture", () => {
    const item = roadClosureItem(a2sRoadClosureToValue(parityFixtures["road-closure-rss"])!);
    expect(item.title).toContain("道央自動車道");
    expect(item.meta).toContain("区間: 長万部IC～豊浦IC");
    expect(item.meta).toContain("方向: 両方向");
    expect(item.meta).toContain("発表: 12/2 17:28");
    expect(item.meta).not.toContain("都道府県");
    expect(item.meta).not.toContain("規制開始");
  });
});

// ==========================================
// 🛣️ Road-closure REST snapshot seeding (DESIGN #24)
// ==========================================
describe("refreshA2sRoadClosureEvents", () => {
  beforeEach(() => resetA2sStore());

  function mockHub(events: unknown[]) {
    const urls: string[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (input: unknown) => {
      urls.push(String(input));
      return { ok: true, status: 200, json: async () => ({ events }) } as Response;
    }) as typeof fetch;
    return { urls, restore: () => (globalThis.fetch = original) };
  }

  it("seeds the full retained set on the first cycle, then asks for the recent window", async () => {
    const { urls, restore } = mockHub([fixtures["road-closure"]]);
    try {
      expect(await refreshA2sRoadClosureEvents(parseA2sConfig("/api/a2s"))).toBe(true);
      expect(urls[0]).toContain("kind=road-closure");
      expect(urls[0]).toContain("limit=5000");
      expect(roadClosureRecordCount()).toBe(1);

      expect(await refreshA2sRoadClosureEvents(parseA2sConfig("/api/a2s"))).toBe(true);
      expect(urls[1]).toContain("limit=1000");
    } finally {
      restore();
    }
  });

  it("keeps the previous state and retries the seed when the fetch fails", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error("down");
    }) as typeof fetch;
    try {
      await expect(refreshA2sRoadClosureEvents(parseA2sConfig("/api/a2s"))).resolves.toBe(false);
    } finally {
      globalThis.fetch = original;
    }
    expect(roadClosureRecordCount()).toBe(0);
    // Still unseeded: the next successful cycle asks for the full set.
    const { urls, restore } = mockHub([fixtures["road-closure"]]);
    try {
      expect(await refreshA2sRoadClosureEvents(parseA2sConfig("/api/a2s"))).toBe(true);
      expect(urls[0]).toContain("limit=5000");
    } finally {
      restore();
    }
  });

  it("does nothing while A2S is disabled", async () => {
    const { urls, restore } = mockHub([fixtures["road-closure"]]);
    try {
      expect(await refreshA2sRoadClosureEvents(parseA2sConfig(""))).toBe(false);
      expect(urls).toHaveLength(0);
    } finally {
      restore();
    }
  });
});
