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
} from "../js/lib/a2s.js";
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
} from "../js/lib/kind-labels.js";
const base = { updatedAt: "2026-09-21T00:00:00.000Z", source: "jma-xml", sources: ["jma-xml"] };
const fixtures = {
  quake: {
    ...base,
    kind: "quake",
    key: "551:2026/09/21 06:00:00",
    telegramId: "20260921060000",
    time: "2026/09/21 06:00:00",
    announcedTime: "2026/09/21 06:03:00",
    issueType: "DetailScale",
    hypocenter: "\u5343\u8449\u770C\u5317\u897F\u90E8",
    magnitude: 5.2,
    depthKm: 70,
    maxScale: 40,
    tsunamiKind: "None",
    lat: 35.6,
    lon: 140.1,
    points: [
      {
        pref: "\u5343\u8449\u770C",
        name: "\u5343\u8449\u5E02\u4E2D\u592E\u533A\u5343\u8449\u6E2F",
        isArea: false,
        scale: 40,
      },
    ],
    prefScales: [],
    lg: {
      maxLgInt: 2,
      category: 1,
      areas: [{ pref: "\u5343\u8449\u770C", name: "\u5343\u8449\u770C\u5317\u897F\u90E8", maxLgInt: 2 }],
      stations: [{ name: "\u5343\u8449\u5E02\u4E2D\u592E\u533A\u5343\u8449\u6E2F", lgInt: 2 }],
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
    hypocenter: "\u5343\u8449\u770C\u5317\u897F\u90E8",
    areaScales: [
      {
        pref: "\u5343\u8449\u770C",
        name: "\u5343\u8449\u770C\u5317\u897F\u90E8",
        scale: 45,
        scaleTo: 50,
        lgFrom: 2,
        lgTo: 3,
      },
    ],
    areaArrivals: [],
    prefs: ["\u5343\u8449\u770C"],
    lgForecast: { from: 2, to: 3 },
  },
  tsunami: {
    ...base,
    kind: "tsunami",
    key: "552:2026/09/21 06:10:00",
    time: "2026/09/21 06:10:00",
    grade: "Watch",
    cancelled: false,
    areas: [
      {
        name: "\u5343\u8449\u770C\u4E5D\u5341\u4E5D\u91CC\u30FB\u5916\u623F",
        grade: "Watch",
        maxHeightLabel: "1m",
        maxHeightValue: 1,
        arrivalLabel: "2026/09/21 07:00:00",
      },
    ],
    observations: [
      {
        station: "\u5343\u8449\u6E2F",
        observedAt: "2026/09/21 06:40:00",
        height: 0.5,
        heightLabel: "0.5m",
        offshore: false,
      },
      {
        station: "\u5343\u8449\u6C96GPS\u6CE2\u6D6A\u8A08",
        observedAt: "2026/09/21 06:35:00",
        height: null,
        heightLabel: "\u5FAE\u5F31",
        offshore: true,
      },
    ],
  },
  warning: {
    ...base,
    kind: "warning",
    key: "warning:120000:121000",
    prefName: "\u5343\u8449\u770C",
    areaName: "\u5317\u6771\u90E8",
    headline: "\u5927\u96E8\u8B66\u5831",
    reportDatetime: "2026-09-21T06:00:00+09:00",
    time: "2026-09-21T06:00:00+09:00",
    maxSeverity: 3,
    released: false,
    warnings: [{ code: "03", name: "\u5927\u96E8\u8B66\u5831", status: "\u767A\u8868", severity: 3 }],
  },
  typhoon: {
    ...base,
    kind: "typhoon",
    key: "typhoon:25",
    number: "25",
    name: "\u30BF\u30A4\u30D5\u30FC\u30F3",
    englishName: "TYPHOON",
    time: "2026-09-21T06:00:00+09:00",
    lines: ["\u53F0\u98A8\u7B2C25\u53F7"],
  },
  flood: {
    ...base,
    kind: "flood",
    key: "flood:\u4E0B\u9928\u6CB3\u5DDD\u4E8B\u52D9\u6240 \u6C34\u6238\u5730\u65B9\u6C17\u8C61\u53F0:\u5C0F\u8C9D\u5DDD:\u5C0F\u8C9D\u5DDD",
    office: "\u4E0B\u9928\u6CB3\u5DDD\u4E8B\u52D9\u6240 \u6C34\u6238\u5730\u65B9\u6C17\u8C61\u53F0",
    river: "\u5C0F\u8C9D\u5DDD",
    rivers: ["\u5C0F\u8C9D\u5DDD"],
    area: "\u5C0F\u8C9D\u5DDD",
    category: "\u6C3E\u6FEB\u8B66\u6212\u60C5\u5831",
    categoryCode: "30",
    severity: 3,
    cancelled: false,
    reportDatetime: "2026-09-21T06:30:00+09:00",
    time: "2026-09-21T06:30:00+09:00",
    title: "\u5C0F\u8C9D\u5DDD\u6C3E\u6FEB\u8B66\u6212\u60C5\u5831",
    headline: "\u5C0F\u8C9D\u5DDD\u306E\u6C34\u4F4D\u304C\u4E0A\u6607\u3057\u3066\u3044\u307E\u3059",
    text: "\u672C\u6587",
    stations: [{ name: "\u4E0B\u9928", waterLevel: "3.21", condition: "\u4E0A\u6607" }],
  },
  sediment: {
    ...base,
    kind: "sediment",
    key: "sediment:\u5343\u8449\u770C:\u5E02\u539F\u5E02",
    prefName: "\u5343\u8449\u770C",
    cityName: "\u5E02\u539F\u5E02",
    cityCode: "1221900",
    reportDatetime: "2026-09-21T06:40:00+09:00",
    time: "2026-09-21T06:40:00+09:00",
    headline: "\u571F\u7802\u707D\u5BB3\u8B66\u6212\u60C5\u5831\u304C\u767A\u8868\u3055\u308C\u307E\u3057\u305F",
    released: false,
  },
  tornado: {
    ...base,
    kind: "tornado",
    key: "tornado:\u929A\u5B50\u5730\u65B9\u6C17\u8C61\u53F0:2026-09-21T06:50:00+09:00",
    office: "\u929A\u5B50\u5730\u65B9\u6C17\u8C61\u53F0",
    areas: ["\u5343\u8449\u770C\u5317\u6771\u90E8"],
    reportDatetime: "2026-09-21T06:50:00+09:00",
    time: "2026-09-21T06:50:00+09:00",
    validUntil: "2026-09-21T07:50:00+09:00",
    headline:
      "\u7ADC\u5DFB\u306A\u3069\u306E\u6FC0\u3057\u3044\u7A81\u98A8\u304C\u767A\u751F\u3057\u3084\u3059\u3044\u6C17\u8C61\u72B6\u6CC1\u3067\u3059",
    text: "\u672C\u6587",
    witnessed: false,
  },
  "record-rain": {
    ...base,
    kind: "record-rain",
    key: "record-rain:\u929A\u5B50\u5730\u65B9\u6C17\u8C61\u53F0:2026-09-21T07:00:00+09:00",
    office: "\u929A\u5B50\u5730\u65B9\u6C17\u8C61\u53F0",
    areas: ["\u5343\u8449\u770C\u5317\u6771\u90E8"],
    station: "\u9999\u53D6\u5E02\u4ED8\u8FD1",
    rainfallMm: 109,
    rainfallLabel: "\u7D04\uFF11\uFF10\uFF19\u30DF\u30EA",
    rainfallType: "analysis",
    reportDatetime: "2026-09-21T07:00:00+09:00",
    time: "2026-09-21T07:00:00+09:00",
    headline: "\u9999\u53D6\u5E02\u4ED8\u8FD1\u3067\u7D04\uFF11\uFF10\uFF19\u30DF\u30EA",
    text: "\u672C\u6587",
  },
  "linear-rain": {
    ...base,
    kind: "linear-rain",
    key: "linear-rain:\u798F\u5CA1\u7BA1\u533A\u6C17\u8C61\u53F0:2026-09-21T07:10:00+09:00",
    office: "\u798F\u5CA1\u7BA1\u533A\u6C17\u8C61\u53F0",
    title: "\u9855\u8457\u306A\u5927\u96E8\u306B\u95A2\u3059\u308B\u798F\u5CA1\u770C\u6C17\u8C61\u60C5\u5831",
    areas: [],
    reportDatetime: "2026-09-21T07:10:00+09:00",
    time: "2026-09-21T07:10:00+09:00",
    headline: "\u7DDA\u72B6\u964D\u6C34\u5E2F\u304C\u767A\u751F\u3057\u3066\u3044\u307E\u3059",
    text: "\u672C\u6587",
  },
  volcano: {
    ...base,
    kind: "volcano",
    key: "volcano:\u685C\u5CF6:\u5674\u706B\u8B66\u5831\u30FB\u4E88\u5831:2026-09-21T07:20:00+09:00",
    volcanoName: "\u685C\u5CF6",
    volcanoCode: "506",
    lat: 31.59,
    lon: 130.66,
    category: "\u5674\u706B\u8B66\u5831\u30FB\u4E88\u5831",
    level: 3,
    levelName: "\u5165\u5C71\u898F\u5236",
    areas: ["\u9E7F\u5150\u5CF6\u5E02"],
    reportDatetime: "2026-09-21T07:20:00+09:00",
    time: "2026-09-21T07:20:00+09:00",
    title: "\u685C\u5CF6\u306B\u95A2\u3059\u308B\u706B\u5C71\u89E3\u8AAC\u60C5\u5831",
    headline: "\u5674\u706B\u8B66\u6212\u30EC\u30D9\u30EB3",
    text: "\u672C\u6587",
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
    stationName: "\u4E0B\u9928",
    riverName: "\u5C0F\u8C9D\u5DDD",
    systemName: "\u5229\u6839\u5DDD",
    lat: null,
    lon: null,
    value: 3.21,
    rain10m: null,
    observedAt: "2026/09/21 07:20",
    time: "2026/09/21 07:20",
    levelState: "\u6C3E\u6FEB\u6CE8\u610F\u6C34\u4F4D\u8D85\u904E",
    stateSeverity: 2,
    thresholds: { standby: 1.9, caution: 2.9, refuge: 3.9, danger: 4.4, flood: 5 },
  },
  dam: {
    ...base,
    kind: "dam",
    key: "dam:086013392954020",
    damCode: "086013392954020",
    name: "\u30C6\u30B9\u30C8\u30C0\u30E0",
    riverName: "\u5C0F\u8C9D\u5DDD",
    systemName: "\u5229\u6839\u5DDD",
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
    areaName: "\u548C\u6B4C\u5C71\u770C",
    prefName: "\u548C\u6B4C\u5C71\u770C",
    level: 1,
    levelName: "\u71B1\u4E2D\u75C7\u8B66\u6212\u30A2\u30E9\u30FC\u30C8",
    target1: { date: "2026/08/15", flag: 1 },
    target2: { date: "2026/08/16", flag: 0 },
    maxWbgt: 33,
    maxWbgtStation: "\u53CB\u30B1\u5CF6",
    stations: [{ name: "\u53CB\u30B1\u5CF6", wbgt: 33 }],
    reportDate: "2026/08/15",
    reportTime: "05:00",
    reportDatetime: "2026-08-15T05:00:00+09:00",
    time: "2026-08-15T05:00:00+09:00",
    released: false,
  },
  evacuation: {
    ...base,
    kind: "evacuation",
    key: "evacuation:12:\u5E02\u539F\u5E02",
    prefCode: "12",
    prefName: "\u5343\u8449\u770C",
    cityCode: "",
    cityName: "\u5E02\u539F\u5E02",
    status: "issued",
    maxLevel: 4,
    headline: "\u4EE4\u548C8\u5E74\u53F0\u98A8\u7B2C25\u53F7",
    announcedAt: "2026/09/21 06:49",
    time: "2026/09/21 06:49",
    districts: [
      {
        name: "\u59C9\u5D0E\u5730\u533A",
        category: "\u907F\u96E3\u6307\u793A",
        level: 4,
        status: "issued",
        issuedAt: "2026/09/21 06:49",
        households: 1200,
        people: 2600,
      },
    ],
    totalHouseholds: 1200,
    totalPeople: 2600,
    official: true,
    sourceUrl: "https://www.bousai.pref.chiba.lg.jp/PUB_VF_Detail_Hinan?pid=x",
  },
  "quake-advisory": {
    ...base,
    kind: "quake-advisory",
    key: "quake-advisory:\u6C17\u8C61\u5E81:2026-09-21T07:30:00+09:00",
    category: "nankai-temporary",
    keyword: "\u5DE8\u5927\u5730\u9707\u6CE8\u610F",
    office: "\u6C17\u8C61\u5E81",
    title:
      "\u5357\u6D77\u30C8\u30E9\u30D5\u5730\u9707\u81E8\u6642\u60C5\u5831\uFF08\u5DE8\u5927\u5730\u9707\u6CE8\u610F\uFF09",
    headline:
      "\u5357\u6D77\u30C8\u30E9\u30D5\u5730\u9707\u81E8\u6642\u60C5\u5831\u304C\u767A\u8868\u3055\u308C\u307E\u3057\u305F",
    text: "\u672C\u6587",
    reportDatetime: "2026-09-21T07:30:00+09:00",
    time: "2026-09-21T07:30:00+09:00",
  },
  "weather-info": {
    ...base,
    kind: "weather-info",
    key: "weather-info:\u929A\u5B50\u5730\u65B9\u6C17\u8C61\u53F0:2026-09-21T07:40:00+09:00",
    office: "\u929A\u5B50\u5730\u65B9\u6C17\u8C61\u53F0",
    title: "\u5927\u96E8\u306B\u95A2\u3059\u308B\u5343\u8449\u770C\u6C17\u8C61\u60C5\u5831",
    category: "\u5927\u96E8",
    areas: ["\u5343\u8449\u770C"],
    reportDatetime: "2026-09-21T07:40:00+09:00",
    time: "2026-09-21T07:40:00+09:00",
    headline: "\u5343\u8449\u770C\u3067\u306F\u5927\u96E8\u306B\u8B66\u6212\u3057\u3066\u304F\u3060\u3055\u3044",
    text: "\u672C\u6587",
  },
  "power-outage": {
    ...base,
    kind: "power-outage",
    key: "power-outage:tepco-pg:12",
    utilityId: "tepco-pg",
    utilityName: "\u6771\u4EAC\u96FB\u529B\u30D1\u30EF\u30FC\u30B0\u30EA\u30C3\u30C9",
    prefCode: "12",
    prefName: "\u5343\u8449\u770C",
    status: "ongoing",
    municipalities: [
      { name: "\u5E02\u539F\u5E02", households: 1200, householdsLabel: "\u7D041,200\u8ED2", lessThan: false },
      {
        name: "\u5343\u8449\u5E02\u4E2D\u592E\u533A",
        households: null,
        householdsLabel: "10\u6238\u672A\u6E80",
        lessThan: true,
      },
    ],
    totalHouseholds: 1240,
    totalHouseholdsLabel: "\u7D041,240\u8ED2",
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
    carrierName: "NTT\u30C9\u30B3\u30E2",
    status: "down",
    areas: [
      { name: "\u6771\u4EAC\u90FD", status: "down" },
      { name: "\u5343\u8449\u770C", status: "degraded" },
    ],
    startedAt: "2026-09-21T06:00:00+09:00",
    endedAt: null,
    detail:
      "\u6771\u4EAC\u90FD\u30FB\u5343\u8449\u770C\u306E\u4E00\u90E8\u30A8\u30EA\u30A2\u3067\u901A\u4FE1\u30B5\u30FC\u30D3\u30B9\u304C\u3054\u5229\u7528\u3044\u305F\u3060\u3051\u306A\u3044\u72B6\u6CC1\u304C\u767A\u751F\u3057\u3066\u3044\u307E\u3059",
    reportedAt: null,
    time: "2026-09-21T06:00:00+09:00",
    sourceUrl: "https://www.docomo.ne.jp/info/outage/",
  },
  // forecast: real payload captured 2026-12-03 via /api/a2s/events?kind=forecast
  forecast: {
    kind: "forecast",
    key: "forecast:VPFD51:\u798F\u5CF6\u5730\u65B9\u6C17\u8C61\u53F0:2026-12-03T14:00:00+09:00",
    category: "daily",
    office: "\u798F\u5CF6\u5730\u65B9\u6C17\u8C61\u53F0",
    title: "\u798F\u5CF6\u770C\u5E9C\u770C\u5929\u6C17\u4E88\u5831",
    areas: ["\u4E2D\u901A\u308A", "\u6D5C\u901A\u308A", "\u4F1A\u6D25"],
    reportDatetime: "2026-12-03T14:00:00+09:00",
    time: "2026-12-03T14:00:00+09:00",
    targetDateTime: "2026-12-03T14:00:00+09:00",
    validUntil: null,
    headline: "\u798F\u5CF6\u770C\u5E9C\u770C\u5929\u6C17\u4E88\u5831",
    text: "",
    source: "jma-xml",
    sources: ["jma-xml"],
    updatedAt: "2026-12-03T04:48:31.846Z",
  },
  // outlook: real payload captured 2026-12-03 via /api/a2s/events?kind=outlook
  outlook: {
    kind: "outlook",
    key: "outlook:VPCK50:\u6C96\u7E04\u6C17\u8C61\u53F0:2026-12-03T14:30:00+09:00",
    category: "seasonal",
    office: "\u6C96\u7E04\u6C17\u8C61\u53F0",
    title: "\u6C96\u7E04\u5730\u65B9\uFF11\u304B\u6708\u4E88\u5831",
    areas: ["\u6C96\u7E04\u5730\u65B9"],
    reportDatetime: "2026-12-03T14:30:00+09:00",
    time: "2026-12-03T14:30:00+09:00",
    targetDateTime: "2026-12-05T00:00:00+09:00",
    validUntil: null,
    headline:
      "\u671F\u9593\u306E\u524D\u534A\u306F\u3001\u6C17\u6E29\u304C\u304B\u306A\u308A\u9AD8\u304F\u306A\u308B\u898B\u8FBC\u307F\u3067\u3059\u3002",
    text: "\u5E73\u5747\u6C17\u6E29\u306F\u3001\u9AD8\u3044\u78BA\u7387\uFF18\uFF10\uFF05\u3067\u3059\u3002\n\uFF11\u9031\u76EE\u306F\u3001\u9AD8\u3044\u78BA\u7387\uFF18\uFF10\uFF05\u3067\u3059\u3002\n\uFF12\u9031\u76EE\u306F\u3001\u9AD8\u3044\u78BA\u7387\uFF17\uFF10\uFF05\u3067\u3059\u3002\n\uFF13\uFF5E\uFF14\u9031\u76EE\u306F\u3001\u9AD8\u3044\u78BA\u7387\uFF16\uFF10\uFF05\u3067\u3059\u3002\n\uFF11\u304B\u6708\u4E88\u5831\uFF1A\u6BCE\u9031\u6728\u66DC\u65E5\u3000\uFF11\uFF14\u6642\uFF13\uFF10\u5206\u3000\u6B21\u56DE\u306F\uFF11\uFF12\u6708\uFF11\uFF10\u65E5\n\uFF13\u304B\u6708\u4E88\u5831\uFF1A\uFF11\uFF12\u6708\uFF12\uFF12\u65E5\uFF08\u706B\uFF09\u3000\uFF11\uFF14\u6642",
    source: "jma-xml",
    sources: ["jma-xml"],
    updatedAt: "2026-12-03T05:12:46.505Z",
  },
  // marine-warning: real payload captured 2026-12-03 via /api/a2s/events?kind=marine-warning
  "marine-warning": {
    kind: "marine-warning",
    key: "marine-warning:VPCU51:\u51FD\u9928\u5730\u65B9\u6C17\u8C61\u53F0:2026-12-03T14:35:00+09:00",
    category: "local",
    office: "\u51FD\u9928\u5730\u65B9\u6C17\u8C61\u53F0",
    title: "\u51FD\u9928\u6D77\u4E0A\u6C17\u8C61",
    areas: [
      "\u5317\u6D77\u9053\u6771\u65B9\u6D77\u4E0A",
      "\u91E7\u8DEF\u6C96",
      "\u65E5\u9AD8\u6C96",
      "\u6A9C\u5C71\u6D25\u8EFD\u6C96",
      "\u6D25\u8EFD\u6D77\u5CE1",
    ],
    warnings: [
      {
        name: "\u6D77\u4E0A\u66B4\u98A8\u8B66\u5831",
        code: "22",
        areas: ["\u5317\u6D77\u9053\u6771\u65B9\u6D77\u4E0A"],
      },
      {
        name: "\u6D77\u4E0A\u5F37\u98A8\u8B66\u5831",
        code: "21",
        areas: ["\u91E7\u8DEF\u6C96"],
      },
      {
        name: "\u6D77\u4E0A\u5F37\u98A8\u8B66\u5831",
        code: "21",
        areas: ["\u65E5\u9AD8\u6C96"],
      },
      {
        name: "\u6D77\u4E0A\u5F37\u98A8\u8B66\u5831",
        code: "21",
        areas: ["\u6A9C\u5C71\u6D25\u8EFD\u6C96"],
      },
      {
        name: "\u6D77\u4E0A\u5F37\u98A8\u8B66\u5831",
        code: "21",
        areas: ["\u6D25\u8EFD\u6D77\u5CE1"],
      },
      {
        name: "\u6D77\u4E0A\u6FC3\u9727\u8B66\u5831",
        code: "11",
        areas: ["\u5317\u6D77\u9053\u6771\u65B9\u6D77\u4E0A"],
      },
      {
        name: "\u6D77\u4E0A\u6FC3\u9727\u8B66\u5831",
        code: "11",
        areas: ["\u91E7\u8DEF\u6C96"],
      },
      {
        name: "\u6D77\u4E0A\u6FC3\u9727\u8B66\u5831",
        code: "11",
        areas: ["\u65E5\u9AD8\u6C96"],
      },
      {
        name: "\u6D77\u4E0A\u6FC3\u9727\u8B66\u5831",
        code: "11",
        areas: ["\u6A9C\u5C71\u6D25\u8EFD\u6C96"],
      },
    ],
    reportDatetime: "2026-12-03T14:35:00+09:00",
    time: "2026-12-03T14:35:00+09:00",
    validUntil: "2026-12-04T12:00:00+09:00",
    headline:
      "\u6D77\u4E0A\u66B4\u98A8\u8B66\u5831\uFF08\u5317\u6D77\u9053\u6771\u65B9\u6D77\u4E0A\uFF09\u3001\u6D77\u4E0A\u5F37\u98A8\u8B66\u5831\uFF08\u91E7\u8DEF\u6C96\u3001\u65E5\u9AD8\u6C96\u3001\u6A9C\u5C71\u6D25\u8EFD\u6C96\u3001\u6D25\u8EFD\u6D77\u5CE1\uFF09\u3001\u6D77\u4E0A\u6FC3\u9727\u8B66\u5831\uFF08\u5317\u6D77\u9053\u6771\u65B9\u6D77\u4E0A\u3001\u91E7\u8DEF\u6C96\u3001\u65E5\u9AD8\u6C96\u3001\u6A9C\u5C71\u6D25\u8EFD\u6C96\uFF09",
    text: "",
    source: "jma-xml",
    sources: ["jma-xml"],
    updatedAt: "2026-12-03T05:36:50.815Z",
  },
  // marine-forecast: real payload captured 2026-12-03 via /api/a2s/events?kind=marine-forecast
  "marine-forecast": {
    kind: "marine-forecast",
    key: "marine-forecast:VPCY51:\u9E7F\u5150\u5CF6\u5730\u65B9\u6C17\u8C61\u53F0:2026-12-03T07:00:00+09:00",
    office: "\u9E7F\u5150\u5CF6\u5730\u65B9\u6C17\u8C61\u53F0",
    title: "\u9E7F\u5150\u5CF6\u6D77\u4E0A\u6C17\u8C61",
    areas: [
      "\u65E5\u5411\u7058",
      "\u9E7F\u5150\u5CF6\u6D77\u57DF",
      "\u5944\u7F8E\u6D77\u57DF",
      "\u4E5D\u5DDE\u5357\u65B9\u6D77\u4E0A\u53CA\u3073\u65E5\u5411\u7058",
    ],
    warnings: [],
    reportDatetime: "2026-12-03T07:00:00+09:00",
    time: "2026-12-03T07:00:00+09:00",
    targetDateTime: "2026-12-03T07:00:00+09:00",
    validUntil: null,
    headline: "\u9E7F\u5150\u5CF6\u6D77\u4E0A\u6C17\u8C61",
    text: "",
    source: "jma-xml",
    sources: ["jma-xml"],
    updatedAt: "2026-12-03T04:43:47.740Z",
  },
  // fdma-report: real payload captured 2026-12-03 via /api/a2s/events?kind=fdma-report
  "fdma-report": {
    kind: "fdma-report",
    key: "fdma-report:20260427tokatijishin",
    stem: "20260427tokatijishin",
    title:
      "\u5341\u52DD\u5730\u65B9\u5357\u90E8\u3092\u9707\u6E90\u3068\u3059\u308B\u5730\u9707\u306B\u3088\u308B\u88AB\u5BB3\u53CA\u3073\u6D88\u9632\u6A5F\u95A2\u7B49\u306E\u5BFE\u5FDC\u72B6\u6CC1\uFF08\u7B2C6\u5831\uFF09",
    titleCore:
      "\u5341\u52DD\u5730\u65B9\u5357\u90E8\u3092\u9707\u6E90\u3068\u3059\u308B\u5730\u9707\u306B\u3088\u308B\u88AB\u5BB3\u53CA\u3073\u6D88\u9632\u6A5F\u95A2\u7B49\u306E\u5BFE\u5FDC\u72B6\u6CC1",
    reportNo: 6,
    publishedAt: "2026-05-07T14:00:00+09:00",
    issuer: "\u6D88\u9632\u5E81\u5FDC\u6025\u5BFE\u7B56\u5BA4",
    areas: ["\u5317\u6D77\u9053"],
    damage: {
      prefectures: [
        {
          name: "\u5317\u6D77\u9053",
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
          housesTotal: null,
        },
      ],
      total: {
        name: "\u5408\u8A08",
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
        housesTotal: null,
      },
    },
    evacuation: {
      note: null,
      prefectures: [],
      total: null,
    },
    hq: [],
    time: "2026-05-07T14:00:00+09:00",
    sourceUrl: "https://www.fdma.go.jp/disaster/info/items/20260427tokatijishin6.pdf",
    source: "fdma",
    sources: ["fdma"],
    updatedAt: "2026-12-03T05:45:59.811Z",
  },
  // tide: real payload captured 2026-12-03 via /api/a2s/events?kind=tide
  tide: {
    kind: "tide",
    key: "tide:124533",
    stationCode: "124533",
    stationName: "\u5343\u8449",
    operatorType: "jcg",
    operatorName: "\u6D77\u4E0A\u4FDD\u5B89\u5E81",
    address: "\u5343\u8449\u770C \u5E02\u539F\u5E02 \u4E94\u4E95",
    lat: 35.56806,
    lon: 140.04556,
    cityCode: "1221900",
    cityName: "\u5E02\u539F\u5E02",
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
    sources: ["jma"],
    updatedAt: "2026-12-03T05:45:58.031Z",
  },
  // lightning: real payload captured 2026-12-03 via /api/a2s/events?kind=lightning
  lightning: {
    kind: "lightning",
    key: "lightning:31",
    prefCode: "31",
    prefName: "\u9CE5\u53D6\u770C",
    maxLevel: 1,
    maxLevelName: "\u96F7\u53EF\u80FD\u6027\u3042\u308A",
    municipalities: [
      {
        code: "31201",
        name: "\u9CE5\u53D6\u5E02",
        maxLevel: 1,
        meshCount: 10,
      },
    ],
    meshCount: 10,
    levelCounts: {
      1: 10,
    },
    baseTime: "2026-12-03T05:40:00.000Z",
    validTime: "2026-12-03T05:40:00.000Z",
    forecast: false,
    released: false,
    time: "2026-12-03T05:40:00.000Z",
    sourceUrl: "https://www.jma.go.jp/bosai/nowc/#elements:thns",
    source: "jma-nowcast",
    sources: ["jma-nowcast"],
    updatedAt: "2026-12-03T05:43:49.745Z",
  },
  // road-closure: real payload captured 2026-12-04 via /api/a2s/events?kind=road-closure
  "road-closure": {
    kind: "road-closure",
    key: "road-closure:\u56FD\u571F\u4EA4\u901A\u7701:\u56FD\u9053439\u53F7:\u4E09\u597D\u5E02\u843D\u5408\u6A4B\u6771",
    provider: "mlit",
    administrator: "\u56FD\u571F\u4EA4\u901A\u7701",
    roadName: "\u56FD\u9053439\u53F7",
    routeCode: null,
    direction: null,
    section: "\u4E09\u597D\u5E02\u843D\u5408\u6A4B\u6771",
    sectionStart: "\u4E09\u597D\u5E02\u843D\u5408\u6A4B\u6771",
    sectionEnd: null,
    category: "planned-work",
    causeText: "\u9053\u8DEF\u5DE5\u4E8B",
    status: "active",
    startedAt: "2026-12-04T09:30:00+09:00",
    liftPlannedAt: "2026-12-04T10:10:00+09:00",
    announcedAt: null,
    prefecture: "\u5FB3\u5CF6\u770C",
    roadClass: "national",
    winter: false,
    lengthKm: 0,
    note: null,
    title:
      "\u56FD\u9053439\u53F7\n \u4E09\u597D\u5E02\u843D\u5408\u6A4B\u6771 \n\u901A\u884C\u6B62\uFF08\u9053\u8DEF\u5DE5\u4E8B\uFF09",
    time: "2026-12-04T09:30:00+09:00",
    sourceUrl: "https://www.road-info-prvs.mlit.go.jp/roadinfo/pc/pcTukokiseiList_88_1.html",
    id: "road-closure:mx877d0s-4vxy4e19c4",
    source: "mlit-road",
    sources: ["mlit-road"],
    receivedAt: "2026-12-03T23:40:57.345Z",
    updatedAt: "2026-12-04T01:30:57.715Z",
  },
};
const parityFixtures = {
  // forecast-overview: real payload captured 2026-12-03 via /api/a2s/events?kind=forecast
  "forecast-overview": {
    kind: "forecast",
    key: "forecast:VPFG50:\u7DB2\u8D70\u5730\u65B9\u6C17\u8C61\u53F0:2026-12-03T10:45:00+09:00",
    category: "overview",
    office: "\u7DB2\u8D70\u5730\u65B9\u6C17\u8C61\u53F0",
    title: "\u5929\u6C17\u6982\u6CC1",
    areas: [],
    reportDatetime: "2026-12-03T10:45:00+09:00",
    time: "2026-12-03T10:45:00+09:00",
    targetDateTime: "2026-12-03T10:45:00+09:00",
    validUntil: null,
    headline: "\u5929\u6C17\u6982\u6CC1",
    text: "\u5317\u6D77\u9053\u4ED8\u8FD1\u306F\u3001\uFF13\u65E5\u306F\u65E5\u672C\u6D77\u304B\u3089\u524D\u7DDA\u3092\u4F34\u3063\u305F\u4F4E\u6C17\u5727\u304C\u8FD1\u3065\u304D\u3001\u6025\u901F\u306B\u767A\u9054\u3057\u306A\u304C\u3089\u591C\u306B\u304B\u3051\u3066\u91E7\u8DEF\u6C96\u3078\u9032\u3080\u3067\u3057\u3087\u3046\u3002\uFF14\u65E5\u306F\u897F\u9AD8\u6771\u4F4E\u306E\u6C17\u5727\u914D\u7F6E\u3068\u306A\u308A\u3001\u591C\u306B\u306F\u65E5\u672C\u6D77\u304B\u3089\u524D\u7DDA\u3092\u4F34\u3063\u305F\u4F4E\u6C17\u5727\u304C\u8FD1\u3065\u304F\u898B\u8FBC\u307F\u3067\u3059\u3002\u3053\u306E\u305F\u3081\u3001\uFF13\u65E5\u306F\u5927\u6C17\u306E\u72B6\u614B\u304C\u4E0D\u5B89\u5B9A\u3067\u3001\uFF14\u65E5\u306B\u304B\u3051\u3066\u6C17\u5727\u306E\u50BE\u304D\u304C\u5927\u304D\u304F\u306A\u308B\u3067\u3057\u3087\u3046\u3002\n\n\u3000\u7DB2\u8D70\u30FB\u5317\u898B\u30FB\u7D0B\u5225\u5730\u65B9\u306E\uFF13\u65E5\uFF19\u6642\u306E\u5929\u6C17\u306F\u3001\u304A\u304A\u3080\u306D\u66C7\u308A\u3068\u306A\u3063\u3066\u3044\u307E\u3059\u3002\n\n\u3000\uFF13\u65E5\u306F\u3001\u96EA\u3067\u3001\u7DB2\u8D70\u30FB\u7D0B\u5225\u5730\u65B9\u3067\u306F\u3075\u3076\u304F\u6240\u304C\u3042\u308B\u3067\u3057\u3087\u3046\u3002\n\n\u3000\uFF14\u65E5\u306F\u3001\u66C7\u308A\u4E00\u6642\u96EA\u3067\u3001\u7DB2\u8D70\u30FB\u7D0B\u5225\u5730\u65B9\u3067\u306F\u3075\u3076\u304F\u6240\u304C\u3042\u308B\u898B\u8FBC\u307F\u3067\u3059\u3002\n\n\u3000\u6D77\u306E\u6CE2\u306E\u9AD8\u3055\u306F\u3001\uFF13\u65E5\u306F\u3001\u7DB2\u8D70\u5730\u65B9\u306F\uFF12\u30E1\u30FC\u30C8\u30EB\u306E\u3061\uFF11\uFF0E\uFF15\u30E1\u30FC\u30C8\u30EB\u3068\u3084\u3084\u9AD8\u304F\u3001\u7D0B\u5225\u5730\u65B9\u306F\uFF11\u30E1\u30FC\u30C8\u30EB\u3067\u3057\u3087\u3046\u3002\uFF14\u65E5\u306F\u3001\u7DB2\u8D70\u5730\u65B9\u306F\uFF12\u30E1\u30FC\u30C8\u30EB\u306E\u3061\uFF13\u30E1\u30FC\u30C8\u30EB\u3068\u9AD8\u304F\u306A\u308A\u3001\u7D0B\u5225\u5730\u65B9\u306F\uFF11\uFF0E\uFF15\u30E1\u30FC\u30C8\u30EB\u306E\u3061\uFF12\uFF0E\uFF15\u30E1\u30FC\u30C8\u30EB\u3068\u3084\u3084\u9AD8\u3044\u898B\u8FBC\u307F\u3067\u3059\u3002",
    source: "jma-xml",
    sources: ["jma-xml"],
    updatedAt: "2026-12-03T04:43:46.789Z",
  },
  // outlook-possibility: real payload captured 2026-12-03 via /api/a2s/events?kind=outlook
  "outlook-possibility": {
    kind: "outlook",
    key: "outlook:VPFW60:\u7532\u5E9C\u5730\u65B9\u6C17\u8C61\u53F0:2026-12-03T11:00:00+09:00",
    category: "possibility",
    office: "\u7532\u5E9C\u5730\u65B9\u6C17\u8C61\u53F0",
    title: "\u5C71\u68A8\u770C\u65E9\u671F\u6CE8\u610F\u60C5\u5831\uFF08\u660E\u3005\u5F8C\u65E5\u4EE5\u964D\uFF09",
    areas: ["\u5C71\u68A8\u770C"],
    reportDatetime: "2026-12-03T11:00:00+09:00",
    time: "2026-12-03T11:00:00+09:00",
    targetDateTime: "2026-12-05T00:00:00+09:00",
    validUntil: null,
    headline: "\u5C71\u68A8\u770C\u65E9\u671F\u6CE8\u610F\u60C5\u5831\uFF08\u660E\u3005\u5F8C\u65E5\u4EE5\u964D\uFF09",
    text: "",
    source: "jma-xml",
    sources: ["jma-xml"],
    updatedAt: "2026-12-03T04:43:46.785Z",
  },
  // marine-warning-general: real payload captured 2026-12-03 via /api/a2s/events?kind=marine-warning
  "marine-warning-general": {
    kind: "marine-warning",
    key: "marine-warning:VPZU54:\u6C17\u8C61\u5E81\u672C\u5E81:2026-12-03T11:30:00+09:00",
    category: "general",
    office: "\u6C17\u8C61\u5E81\u672C\u5E81",
    title: "\u5168\u822C\u6D77\u4E0A\u8B66\u5831",
    areas: [
      "\u4F4E\u6C17\u5727",
      "\u65E5\u672C\u6D77",
      "\u9EC4\u6D77",
      "\u6771\u30B7\u30CA\u6D77",
      "\u5357\u30B7\u30CA\u6D77\u5317\u90E8",
      "\u7DEF\u5EA6\u7D4C\u5EA6\u9818\u57DF",
      "\u30AA\u30DB\u30FC\u30C4\u30AF\u6D77",
      "\u30AB\u30E0\u30C1\u30E3\u30C4\u30AB\u306E\u6771",
    ],
    warnings: [
      {
        name: "\u6D77\u4E0A\u66B4\u98A8\u8B66\u5831",
        code: "22",
        areas: ["\u4F4E\u6C17\u5727"],
      },
      {
        name: "\u6D77\u4E0A\u5F37\u98A8\u8B66\u5831",
        code: "21",
        areas: ["\u4F4E\u6C17\u5727"],
      },
      {
        name: "\u6D77\u4E0A\u6FC3\u9727\u8B66\u5831",
        code: "11",
        areas: [
          "\u65E5\u672C\u6D77",
          "\u9EC4\u6D77",
          "\u6771\u30B7\u30CA\u6D77",
          "\u5357\u30B7\u30CA\u6D77\u5317\u90E8",
        ],
      },
      {
        name: "\u6D77\u4E0A\u6FC3\u9727\u8B66\u5831",
        code: "11",
        areas: ["\u7DEF\u5EA6\u7D4C\u5EA6\u9818\u57DF"],
      },
      {
        name: "\u6D77\u4E0A\u7740\u6C37\u8B66\u5831",
        code: "10",
        areas: ["\u30AA\u30DB\u30FC\u30C4\u30AF\u6D77", "\u65E5\u672C\u6D77"],
      },
      {
        name: "\u6D77\u4E0A\u7740\u6C37\u8B66\u5831",
        code: "10",
        areas: ["\u30AB\u30E0\u30C1\u30E3\u30C4\u30AB\u306E\u6771"],
      },
    ],
    reportDatetime: "2026-12-03T11:30:00+09:00",
    time: "2026-12-03T11:30:00+09:00",
    validUntil: "2026-12-04T09:00:00+09:00",
    headline:
      "\u6D77\u4E0A\u66B4\u98A8\u8B66\u5831\uFF08\u4F4E\u6C17\u5727\uFF09\u3001\u6D77\u4E0A\u5F37\u98A8\u8B66\u5831\uFF08\u4F4E\u6C17\u5727\uFF09\u3001\u6D77\u4E0A\u6FC3\u9727\u8B66\u5831\uFF08\u65E5\u672C\u6D77\u3001\u9EC4\u6D77\u3001\u6771\u30B7\u30CA\u6D77\u3001\u5357\u30B7\u30CA\u6D77\u5317\u90E8\u3001\u7DEF\u5EA6\u7D4C\u5EA6\u9818\u57DF\uFF09\u3001\u6D77\u4E0A\u7740\u6C37\u8B66\u5831\uFF08\u30AA\u30DB\u30FC\u30C4\u30AF\u6D77\u3001\u65E5\u672C\u6D77\u3001\u30AB\u30E0\u30C1\u30E3\u30C4\u30AB\u306E\u6771\uFF09",
    text: "\u6240\u3005\u6FC3\u3044\u9727\u306E\u305F\u3081\u898B\u901A\u3057\u304C\u60AA\u304F\u306A\u3063\u3066\u3044\u308B\n\u4E26\u306E\u7740\u6C37\u3068\u306A\u308B\u304A\u305D\u308C\u304C\u3042\u308B\n\u5F31\u3044\u7740\u6C37\u3068\u306A\u308B\u304A\u305D\u308C\u304C\u3042\u308B",
    source: "jma-xml",
    sources: ["jma-xml"],
    updatedAt: "2026-12-03T04:43:47.747Z",
  },
  // fdma-report-rich: real payload captured 2026-12-03 via /api/a2s/events?kind=fdma-report
  "fdma-report-rich": {
    kind: "fdma-report",
    key: "fdma-report:20260918taihuu25gou",
    stem: "20260918taihuu25gou",
    title:
      "\u4EE4\u548C8\u5E74\u53F0\u98A8\u7B2C25\u53F7\u3001\u7B2C26\u53F7\u53CA\u3073\u524D\u7DDA\u306B\u3088\u308B\u5927\u96E8\u88AB\u5BB3\u53CA\u3073\u6D88\u9632\u6A5F\u95A2\u7B49\u306E\u5BFE\u5FDC\u72B6\u6CC1\uFF08\u7B2C26\u5831\uFF09",
    titleCore:
      "\u4EE4\u548C8\u5E74\u53F0\u98A8\u7B2C25\u53F7\u3001\u7B2C26\u53F7\u53CA\u3073\u524D\u7DDA\u306B\u3088\u308B\u5927\u96E8\u88AB\u5BB3\u53CA\u3073\u6D88\u9632\u6A5F\u95A2\u7B49\u306E\u5BFE\u5FDC\u72B6\u6CC1",
    reportNo: 26,
    publishedAt: "2026-11-10T17:00:00+09:00",
    issuer: "\u6D88\u9632\u5E81\u5FDC\u6025\u5BFE\u7B56\u5BA4",
    areas: [
      "\u8328\u57CE\u770C",
      "\u57FC\u7389\u770C",
      "\u5343\u8449\u770C",
      "\u6771\u4EAC\u90FD",
      "\u795E\u5948\u5DDD\u770C",
      "\u718A\u672C\u770C",
      "\u5BAE\u5D0E\u770C",
      "\u6C96\u7E04\u770C",
    ],
    damage: {
      prefectures: [
        {
          name: "\u8328\u57CE\u770C",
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
          housesTotal: 45,
        },
        {
          name: "\u57FC\u7389\u770C",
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
          housesTotal: 1,
        },
        {
          name: "\u5343\u8449\u770C",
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
          housesTotal: 3439,
        },
        {
          name: "\u6771\u4EAC\u90FD",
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
          housesTotal: 6,
        },
        {
          name: "\u795E\u5948\u5DDD\u770C",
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
          housesTotal: 152,
        },
        {
          name: "\u718A\u672C\u770C",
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
          housesTotal: null,
        },
        {
          name: "\u5BAE\u5D0E\u770C",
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
          housesTotal: 3,
        },
      ],
      total: {
        name: "\u5408\u8A08",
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
        housesTotal: 3646,
      },
    },
    evacuation: {
      note: null,
      prefectures: [
        {
          name: "\u5343\u8449\u770C",
          emergencyMunicipalities: null,
          emergencyHouseholds: null,
          emergencyPersons: null,
          instructionMunicipalities: 10,
          instructionHouseholds: 464,
          instructionPersons: 996,
        },
        {
          name: "\u795E\u5948\u5DDD\u770C",
          emergencyMunicipalities: null,
          emergencyHouseholds: null,
          emergencyPersons: null,
          instructionMunicipalities: 1,
          instructionHouseholds: 16,
          instructionPersons: 17,
        },
      ],
      total: {
        name: "\u5408\u8A08",
        emergencyMunicipalities: null,
        emergencyHouseholds: null,
        emergencyPersons: null,
        instructionMunicipalities: 20,
        instructionHouseholds: 480,
        instructionPersons: 1013,
      },
    },
    hq: [
      {
        prefecture: "\u5343\u8449\u770C",
        body: "\u707D\u5BB3\u5BFE\u7B56\u672C\u90E8",
        established: {
          text: "9\u670821\u65E512\u664230\u5206",
          atIso: "2026-09-21T12:30:00+09:00",
        },
        abolished: {
          text: "10\u670821\u65E516\u664239\u5206",
          atIso: "2026-10-21T16:39:00+09:00",
        },
      },
      {
        prefecture: "\u6771\u4EAC\u90FD",
        body: "\u5BFE\u7B56\u672C\u90E8",
        established: {
          text: "9\u670821\u65E511\u66420\u5206",
          atIso: "2026-09-21T11:00:00+09:00",
        },
        abolished: {
          text: "10\u670814\u65E514\u66420\u5206",
          atIso: "2026-10-14T14:00:00+09:00",
        },
      },
      {
        prefecture: "\u795E\u5948\u5DDD\u770C",
        body: "\u707D\u5BB3\u5BFE\u7B56\u672C\u90E8",
        established: {
          text: "9\u670821\u65E516\u664230\u5206",
          atIso: "2026-09-21T16:30:00+09:00",
        },
        abolished: {
          text: "10\u67082\u65E518\u66420\u5206",
          atIso: "2026-10-02T18:00:00+09:00",
        },
      },
      {
        prefecture: "\u6C96\u7E04\u770C",
        body: "\u707D\u5BB3\u5BFE\u7B56\u672C\u90E8",
        established: {
          text: "9\u670825\u65E513\u66420\u5206",
          atIso: "2026-09-25T13:00:00+09:00",
        },
        abolished: {
          text: "9\u670828\u65E517\u664215\u5206",
          atIso: "2026-09-28T17:15:00+09:00",
        },
      },
    ],
    time: "2026-11-10T17:00:00+09:00",
    sourceUrl: "https://www.fdma.go.jp/disaster/info/items/20260918taihuu25gou26.pdf",
    source: "fdma",
    sources: ["fdma"],
    updatedAt: "2026-12-03T05:45:59.807Z",
  },
  // tide-warning: real payload captured 2026-12-03 via /api/a2s/events?kind=tide
  "tide-warning": {
    kind: "tide",
    key: "tide:188121",
    stationCode: "188121",
    stationName: "\u5357\u98A8\u6CCA",
    operatorType: "phb",
    operatorName: "\u6E2F\u6E7E\u5C40",
    address: "\u5C71\u53E3\u770C \u4E0B\u95A2\u5E02 \u5F66\u5CF6\u897F\u5C71\u753A\uFF13\u4E01\u76EE",
    lat: 33.94833,
    lon: 130.87694,
    cityCode: "3520100",
    cityName: "\u4E0B\u95A2\u5E02",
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
    sources: ["jma"],
    updatedAt: "2026-12-03T05:45:58.031Z",
  },
  // lightning-wide: real payload captured 2026-12-03 via /api/a2s/events?kind=lightning
  "lightning-wide": {
    kind: "lightning",
    key: "lightning:28",
    prefCode: "28",
    prefName: "\u5175\u5EAB\u770C",
    maxLevel: 1,
    maxLevelName: "\u96F7\u53EF\u80FD\u6027\u3042\u308A",
    municipalities: [
      {
        code: "28105",
        name: "\u795E\u6238\u5E02\u5175\u5EAB\u533A",
        maxLevel: 1,
        meshCount: 5,
      },
      {
        code: "28109",
        name: "\u795E\u6238\u5E02\u5317\u533A",
        maxLevel: 1,
        meshCount: 21,
      },
      {
        code: "28110",
        name: "\u795E\u6238\u5E02\u4E2D\u592E\u533A",
        maxLevel: 1,
        meshCount: 6,
      },
      {
        code: "28201",
        name: "\u59EB\u8DEF\u5E02",
        maxLevel: 1,
        meshCount: 22,
      },
      {
        code: "28209",
        name: "\u8C4A\u5CA1\u5E02",
        maxLevel: 1,
        meshCount: 14,
      },
      {
        code: "28210",
        name: "\u52A0\u53E4\u5DDD\u5E02",
        maxLevel: 1,
        meshCount: 8,
      },
      {
        code: "28213",
        name: "\u897F\u8107\u5E02",
        maxLevel: 1,
        meshCount: 1,
      },
      {
        code: "28216",
        name: "\u9AD8\u7802\u5E02",
        maxLevel: 1,
        meshCount: 9,
      },
      {
        code: "28219",
        name: "\u4E09\u7530\u5E02",
        maxLevel: 1,
        meshCount: 20,
      },
      {
        code: "28220",
        name: "\u52A0\u897F\u5E02",
        maxLevel: 1,
        meshCount: 4,
      },
      {
        code: "28221",
        name: "\u4E39\u6CE2\u7BE0\u5C71\u5E02",
        maxLevel: 1,
        meshCount: 14,
      },
      {
        code: "28223",
        name: "\u4E39\u6CE2\u5E02",
        maxLevel: 1,
        meshCount: 11,
      },
      {
        code: "28225",
        name: "\u671D\u6765\u5E02",
        maxLevel: 1,
        meshCount: 34,
      },
      {
        code: "28227",
        name: "\u5B8D\u7C9F\u5E02",
        maxLevel: 1,
        meshCount: 2,
      },
      {
        code: "28229",
        name: "\u305F\u3064\u306E\u5E02",
        maxLevel: 1,
        meshCount: 3,
      },
      {
        code: "28365",
        name: "\u591A\u53EF\u753A",
        maxLevel: 1,
        meshCount: 6,
      },
      {
        code: "28442",
        name: "\u5E02\u5DDD\u753A",
        maxLevel: 1,
        meshCount: 2,
      },
      {
        code: "28443",
        name: "\u798F\u5D0E\u753A",
        maxLevel: 1,
        meshCount: 4,
      },
      {
        code: "28446",
        name: "\u795E\u6CB3\u753A",
        maxLevel: 1,
        meshCount: 9,
      },
    ],
    meshCount: 189,
    levelCounts: {
      1: 189,
    },
    baseTime: "2026-12-03T05:40:00.000Z",
    validTime: "2026-12-03T05:40:00.000Z",
    forecast: false,
    released: false,
    time: "2026-12-03T05:40:00.000Z",
    sourceUrl: "https://www.jma.go.jp/bosai/nowc/#elements:thns",
    source: "jma-nowcast",
    sources: ["jma-nowcast"],
    updatedAt: "2026-12-03T05:43:49.745Z",
  },
  // road-closure-rss: NEXCO東日本 RSS draft shape (aegis-lib-road-closure
  // expected fixture) in the hub envelope — no prefecture, no start
  // or planned-lift times, announcement time only.
  "road-closure-rss": {
    kind: "road-closure",
    key: "road-closure:NEXCO\u6771\u65E5\u672C:\u9053\u592E\u81EA\u52D5\u8ECA\u9053:\u9577\u4E07\u90E8IC\uFF5E\u8C4A\u6D66IC",
    provider: "nexco-east-rss",
    administrator: "NEXCO\u6771\u65E5\u672C",
    roadName: "\u9053\u592E\u81EA\u52D5\u8ECA\u9053",
    routeCode: "E5",
    direction: "\u4E21\u65B9\u5411",
    section: "\u9577\u4E07\u90E8IC\uFF5E\u8C4A\u6D66IC",
    sectionStart: "\u9577\u4E07\u90E8IC",
    sectionEnd: "\u8C4A\u6D66IC",
    category: "emergency-work",
    causeText: "\u7DCA\u6025",
    status: "active",
    startedAt: null,
    liftPlannedAt: null,
    announcedAt: "2026-12-02T17:28:44+09:00",
    prefecture: null,
    roadClass: "expressway",
    winter: false,
    lengthKm: null,
    note: null,
    title:
      "\u3010E5\u3011\u9053\u592E\u81EA\u52D5\u8ECA\u9053 \u9577\u4E07\u90E8IC\u21D4\u8C4A\u6D66IC\uFF08\u4E21\u65B9\u5411\uFF09\u7DCA\u6025\u591C\u9593\u901A\u884C\u6B62\u3081\u306E\u304A\u77E5\u3089\u305B",
    time: "2026-12-02T17:28:44+09:00",
    sourceUrl: "https://www.e-nexco.co.jp/cms_assets/emergency/2026/12/02/261202_02_1.pdf",
    source: "mlit-road",
    sources: ["mlit-road"],
    updatedAt: "2026-12-03T05:45:59.811Z",
  },
};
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
    expect(
      isA2sEvent({
        kind: "evacuation",
        key: "x",
        prefName: "\u5343\u8449\u770C",
        cityName: "\u5E02\u539F\u5E02",
        districts: [],
      }),
    ).toBe(false);
    expect(isA2sEvent({ kind: "river", key: "x", stationCode: "1" })).toBe(false);
    expect(isA2sEvent({ kind: "quake-advisory", key: "x", category: "nankai-temporary" })).toBe(false);
    expect(isA2sEvent({ kind: "weather-info", key: "x", title: "t", category: "\u5927\u96E8" })).toBe(false);
    expect(
      isA2sEvent({
        kind: "power-outage",
        key: "x",
        utilityName: "u",
        prefName: "\u5343\u8449\u770C",
        municipalities: [],
      }),
    ).toBe(false);
    expect(
      isA2sEvent({
        kind: "telecom-outage",
        key: "x",
        carrier: "docomo",
        carrierName: "NTT\u30C9\u30B3\u30E2",
        areas: [],
      }),
    ).toBe(false);
    expect(
      isA2sEvent({ kind: "telecom-outage", key: "x", carrier: "au", carrierName: "au", areas: [], status: "down" }),
    ).toBe(false);
    expect(
      isA2sEvent({
        kind: "telecom-outage",
        key: "x",
        carrier: "docomo",
        carrierName: "NTT\u30C9\u30B3\u30E2",
        areas: [],
        status: "ongoing",
      }),
    ).toBe(false);
    expect(isA2sEvent({ kind: "tide", key: "x", stationCode: "1", stationName: "\u5343\u8449" })).toBe(false);
    expect(
      isA2sEvent({
        kind: "lightning",
        key: "x",
        prefCode: "31",
        prefName: "\u9CE5\u53D6\u770C",
        maxLevel: 1,
        municipalities: [],
      }),
    ).toBe(false);
    expect(isA2sEvent({ kind: "fdma-report", key: "x", stem: "s", title: "t", reportNo: 1, publishedAt: "p" })).toBe(
      false,
    );
    expect(isA2sEvent({ kind: "marine-warning", key: "x", category: "local", title: "t" })).toBe(false);
    expect(isA2sEvent({ kind: "marine-forecast", key: "x", title: "t", warnings: [] })).toBe(false);
    expect(isA2sEvent({ kind: "forecast", key: "x", category: "daily" })).toBe(false);
    expect(isA2sEvent({ kind: "outlook", key: "x", title: "t", reportDatetime: "2026-12-03T14:30:00+09:00" })).toBe(
      false,
    );
    expect(
      isA2sEvent({
        kind: "road-closure",
        key: "x",
        roadName: "\u56FD\u90531\u53F7",
        section: "s",
        title: "t",
        time: "t",
      }),
    ).toBe(false);
    expect(
      isA2sEvent({
        kind: "road-closure",
        key: "x",
        roadName: "\u56FD\u90531\u53F7",
        section: "s",
        title: "t",
        time: "t",
        status: "scheduled",
      }),
    ).toBe(false);
    expect(isA2sEvent({ kind: "unknown-kind", key: "x" })).toBe(false);
    expect(applyA2sEvent({ kind: "flood", key: "x" })).toBe("invalid");
  });
  it("has a Japanese kind label for every kind", () => {
    for (const kind of A2S_EVENT_KINDS) {
      expect(KIND_LABELS[kind], kind).toBeTruthy();
    }
  });
});
describe("converters (stage 3 kinds)", () => {
  it("flood: carries rivers, severity, stations", () => {
    const v = a2sFloodToValue(fixtures.flood);
    expect(v.river).toBe("\u5C0F\u8C9D\u5DDD");
    expect(v.severity).toBe(3);
    expect(v.cancelled).toBe(false);
    expect(v.stations[0]).toEqual({ name: "\u4E0B\u9928", waterLevel: "3.21", condition: "\u4E0A\u6607" });
    expect(a2sFloodToValue(fixtures.quake)).toBeNull();
  });
  it("sediment / tornado / record-rain / linear-rain: core fields", () => {
    expect(a2sSedimentToValue(fixtures.sediment).cityName).toBe("\u5E02\u539F\u5E02");
    const t = a2sTornadoToValue(fixtures.tornado);
    expect(t.areas).toEqual(["\u5343\u8449\u770C\u5317\u6771\u90E8"]);
    expect(t.validUntil).toContain("07:50");
    const r = a2sRecordRainToValue(fixtures["record-rain"]);
    expect(r.rainfallMm).toBe(109);
    expect(r.rainfallType).toBe("analysis");
    expect(a2sLinearRainToValue(fixtures["linear-rain"]).title).toContain("\u9855\u8457\u306A\u5927\u96E8");
  });
  it("volcano: level and coordinates carried, bad coordinates dropped", () => {
    const v = a2sVolcanoToValue(fixtures.volcano);
    expect(v.level).toBe(3);
    expect(v.levelName).toBe("\u5165\u5C71\u898F\u5236");
    expect(v.lat).toBeCloseTo(31.59);
    const bad = a2sVolcanoToValue({ ...fixtures.volcano, lat: 123 });
    expect(bad.lat).toBeNull();
  });
  it("river / dam: thresholds and discharge state", () => {
    const r = a2sRiverToValue(fixtures.river);
    expect(r.levelState).toBe("\u6C3E\u6FEB\u6CE8\u610F\u6C34\u4F4D\u8D85\u904E");
    expect(r.thresholds.caution).toBe(2.9);
    const d = a2sDamToValue(fixtures.dam);
    expect(d.discharging).toBe(true);
    expect(d.storageRate).toBe(82.3);
  });
  it("heat: targets and station WBGT carried", () => {
    const h = a2sHeatToValue(fixtures.heat);
    expect(h.level).toBe(1);
    expect(h.maxWbgtStation).toBe("\u53CB\u30B1\u5CF6");
    expect(h.stations[0].wbgt).toBe(33);
  });
  it("evacuation: districts, totals and the official flag", () => {
    const v = a2sEvacuationToValue(fixtures.evacuation);
    expect(v.status).toBe("issued");
    expect(v.maxLevel).toBe(4);
    expect(v.official).toBe(true);
    expect(v.districts[0].category).toBe("\u907F\u96E3\u6307\u793A");
    expect(v.totalPeople).toBe(2600);
    const yahoo = a2sEvacuationToValue({ ...fixtures.evacuation, official: false });
    expect(yahoo.official).toBe(false);
  });
});
describe("store semantics (stage 3 kinds)", () => {
  beforeEach(() => resetA2sStore());
  it("sediment: a release removes the municipality from the active set", () => {
    expect(applyA2sEvent(fixtures.sediment)).toBe("applied");
    expect(activeSediments()).toHaveLength(1);
    expect(applyA2sEvent({ ...fixtures.sediment, released: true, updatedAt: "2026-09-21T01:00:00.000Z" })).toBe(
      "applied",
    );
    expect(activeSediments()).toHaveLength(0);
  });
  it("heat: a release removes the area; level 0 is retained but not an alert", () => {
    expect(applyA2sEvent(fixtures.heat)).toBe("applied");
    expect(activeHeatAlerts()).toHaveLength(1);
    expect(applyA2sEvent({ ...fixtures.heat, released: true, updatedAt: "2026-08-15T06:00:00.000Z" })).toBe("applied");
    expect(activeHeatAlerts()).toHaveLength(0);
  });
  it("evacuation: issued \u2192 active; lifted \u2192 removed and kept as a lift notice; re-issue clears the notice", () => {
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
    expect(
      applyA2sEvent({
        ...fixtures.flood,
        cancelled: true,
        severity: 0,
        category: "\u89E3\u9664",
        updatedAt: "2026-09-21T02:00:00.000Z",
      }),
    ).toBe("applied");
    const floods = activeFloods();
    expect(floods).toHaveLength(1);
    expect(floods[0].cancelled).toBe(true);
  });
  it("river: the newest observation per station wins; alerts filter at \u6C3E\u6FEB\u6CE8\u610F", () => {
    expect(applyA2sEvent(fixtures.river)).toBe("applied");
    expect(riverAlerts()).toHaveLength(1);
    expect(
      applyA2sEvent({
        ...fixtures.river,
        levelState: "\u5E73\u5E38",
        stateSeverity: 0,
        value: 1.2,
        updatedAt: "2026-09-21T02:00:00.000Z",
      }),
    ).toBe("applied");
    expect(riverAlerts()).toHaveLength(0);
  });
  it("dam: only discharging dams are listed", () => {
    expect(applyA2sEvent(fixtures.dam)).toBe("applied");
    expect(dischargingDams()).toHaveLength(1);
    expect(
      applyA2sEvent({ ...fixtures.dam, discharging: false, outflow: 0, updatedAt: "2026-09-21T02:00:00.000Z" }),
    ).toBe("applied");
    expect(dischargingDams()).toHaveLength(0);
  });
  it("volcano reports are retained newest-first", () => {
    expect(applyA2sEvent(fixtures.volcano)).toBe("applied");
    expect(recentVolcanoes()[0].volcanoName).toBe("\u685C\u5CF6");
  });
  it("river/dam events do not advance the REST recovery cursor", () => {
    expect(applyA2sEvent(fixtures.river)).toBe("applied");
    expect(applyA2sEvent(fixtures.quake)).toBe("applied");
    expect(applyA2sEvent(fixtures.quake)).toBe("duplicate");
  });
});
describe("refreshA2sWaterEvents", () => {
  beforeEach(() => resetA2sStore());
  it("fetches kind=river, kind=dam and kind=tide separately and applies them", async () => {
    const urls = [];
    const original = globalThis.fetch;
    globalThis.fetch = async (url) => {
      const u = String(url);
      urls.push(u);
      const kind = u.includes("kind=river") ? "river" : u.includes("kind=tide") ? "tide" : "dam";
      return {
        ok: true,
        json: async () => ({ events: [fixtures[kind]] }),
      };
    };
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
    globalThis.fetch = async () => {
      throw new Error("network down");
    };
    try {
      await expect(refreshA2sWaterEvents(parseA2sConfig("/api/a2s"))).resolves.toBe(false);
    } finally {
      globalThis.fetch = original;
    }
  });
});
describe("bot canon labels and colours", () => {
  it("evacuation levels and colours match the bot (L3 red / L4 purple / L5 black / lifted grey)", () => {
    expect(evacuationLevelLabel(3)).toBe("\u30EC\u30D9\u30EB3 \u9AD8\u9F62\u8005\u7B49\u907F\u96E3");
    expect(evacuationLevelLabel(4)).toBe("\u30EC\u30D9\u30EB4 \u907F\u96E3\u6307\u793A");
    expect(evacuationLevelLabel(5)).toBe("\u30EC\u30D9\u30EB5 \u7DCA\u6025\u5B89\u5168\u78BA\u4FDD");
    expect(evacuationColor({ status: "issued", maxLevel: 3 })).toBe("#d32f2f");
    expect(evacuationColor({ status: "issued", maxLevel: 4 })).toBe("#8e24aa");
    expect(evacuationColor({ status: "issued", maxLevel: 5 })).toBe("#212121");
    expect(evacuationColor({ status: "issued", maxLevel: null })).toBe("#ef6c00");
    expect(evacuationColor({ status: "lifted", maxLevel: null })).toBe("#78909c");
    expect(evacuationTitle(a2sEvacuationToValue(fixtures.evacuation))).toBe(
      "\u907F\u96E3\u60C5\u5831 \u5343\u8449\u770C\u5E02\u539F\u5E02",
    );
    expect(evacuationTitle(a2sEvacuationToValue({ ...fixtures.evacuation, status: "lifted" }))).toBe(
      "\u907F\u96E3\u60C5\u5831 \u89E3\u9664 \u5343\u8449\u770C\u5E02\u539F\u5E02",
    );
  });
  it("evacuation source label separates official portals from the Yahoo fallback", () => {
    expect(evacuationSourceLabel({ official: true, prefName: "\u5343\u8449\u770C" })).toBe(
      "\u5343\u8449\u770C\u9632\u707D\u30DD\u30FC\u30BF\u30EB",
    );
    expect(evacuationSourceLabel({ official: false, prefName: "\u5343\u8449\u770C" })).toBe(
      "Yahoo!\u5929\u6C17\u30FB\u707D\u5BB3",
    );
  });
  it("evacuation district lines cap at 10 with the bot's format", () => {
    const many = a2sEvacuationToValue({
      ...fixtures.evacuation,
      districts: Array.from({ length: 12 }, (_, i) => ({
        name: `\u5730\u533A${i + 1}`,
        category: "\u907F\u96E3\u6307\u793A",
        level: 4,
        status: "issued",
        issuedAt: null,
        households: null,
        people: null,
      })),
    });
    const lines = evacuationDistrictLines(many);
    expect(lines).toHaveLength(10);
    expect(lines[0]).toBe("\u5730\u533A1\uFF08\u907F\u96E3\u6307\u793A\uFF09");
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
    expect(volcanoColor({ category: "\u5674\u706B\u901F\u5831", level: null })).toBe("#d32f2f");
    expect(volcanoColor({ category: "\u89B3\u6E2C\u5831", level: 3 })).toBe("#ef6c00");
    expect(volcanoColor({ category: "\u5674\u706B\u8B66\u5831\u30FB\u4E88\u5831", level: null })).toBe("#ef6c00");
    expect(volcanoColor({ category: "\u89E3\u8AAC\u60C5\u5831", level: null })).toBe("#607d8b");
    expect(damColor({ discharging: true })).toBe("#ef6c00");
    expect(damColor({ discharging: false })).toBe("#42a5f5");
  });
  it("rainfall provenance and river threshold lines follow the bot", () => {
    expect(rainfallTypeLabel("observed")).toBe("\u89B3\u6E2C");
    expect(rainfallTypeLabel("analysis")).toBe("\u89E3\u6790\u96E8\u91CF");
    expect(rainfallTypeLabel(null)).toBe("");
    const line = riverThresholdLine(a2sRiverToValue(fixtures.river));
    expect(line).toBe(
      "\u6C34\u9632\u56E3\u5F85\u6A5F 1.9m / \u6C3E\u6FEB\u6CE8\u610F 2.9m / \u907F\u96E3\u5224\u65AD 3.9m / \u6C3E\u6FEB\u5371\u967A 4.4m / \u6C3E\u6FEB\u767A\u751F 5m",
    );
  });
  it("flood advisory item composes title, meta and station lines", () => {
    const item = floodAdvisoryItem(a2sFloodToValue(fixtures.flood));
    expect(item.title).toBe("\u5C0F\u8C9D\u5DDD\u6C3E\u6FEB\u8B66\u6212\u60C5\u5831");
    expect(item.color).toBe("#ef6c00");
    expect(item.meta).toContain("\u5BFE\u8C61\u6CB3\u5DDD: \u5C0F\u8C9D\u5DDD");
    expect(item.lines.some((l) => l.includes("\u4E0B\u9928"))).toBe(true);
  });
});
describe("converters (coverage expansion kinds)", () => {
  it("quake-advisory: category, keyword and telegram text carried", () => {
    const v = a2sQuakeAdvisoryToValue(fixtures["quake-advisory"]);
    expect(v.category).toBe("nankai-temporary");
    expect(v.keyword).toBe("\u5DE8\u5927\u5730\u9707\u6CE8\u610F");
    expect(v.title).toContain("\u5357\u6D77\u30C8\u30E9\u30D5\u5730\u9707\u81E8\u6642\u60C5\u5831");
    expect(a2sQuakeAdvisoryToValue(fixtures.quake)).toBeNull();
    const noKeyword = a2sQuakeAdvisoryToValue({
      ...fixtures["quake-advisory"],
      category: "nankai-commentary",
      keyword: null,
    });
    expect(noKeyword.keyword).toBeNull();
  });
  it("weather-info: category and areas carried", () => {
    const v = a2sWeatherInfoToValue(fixtures["weather-info"]);
    expect(v.category).toBe("\u5927\u96E8");
    expect(v.areas).toEqual(["\u5343\u8449\u770C"]);
    expect(a2sWeatherInfoToValue(fixtures.quake)).toBeNull();
  });
  it("power-outage: municipalities, totals, transition carried", () => {
    const v = a2sPowerOutageToValue(fixtures["power-outage"]);
    expect(v.utilityName).toBe("\u6771\u4EAC\u96FB\u529B\u30D1\u30EF\u30FC\u30B0\u30EA\u30C3\u30C9");
    expect(v.status).toBe("ongoing");
    expect(v.totalHouseholds).toBe(1240);
    expect(v.totalHouseholdsLabel).toBe("\u7D041,240\u8ED2");
    expect(v.municipalities[0]).toMatchObject({ name: "\u5E02\u539F\u5E02", households: 1200, lessThan: false });
    expect(v.municipalities[1].households).toBeNull();
    expect(v.municipalities[1].lessThan).toBe(true);
    expect(v.transition).toBe("occurred");
    expect(a2sPowerOutageToValue(fixtures.quake)).toBeNull();
  });
});
describe("store semantics (coverage expansion kinds)", () => {
  beforeEach(() => resetA2sStore());
  it("quake-advisory / weather-info are retained newest-first", () => {
    expect(applyA2sEvent(fixtures["quake-advisory"])).toBe("applied");
    expect(applyA2sEvent(fixtures["weather-info"])).toBe("applied");
    expect(recentQuakeAdvisories()[0].keyword).toBe("\u5DE8\u5927\u5730\u9707\u6CE8\u610F");
    expect(recentWeatherInfos()[0].category).toBe("\u5927\u96E8");
    const newer = {
      ...fixtures["weather-info"],
      key: "weather-info:\u929A\u5B50\u5730\u65B9\u6C17\u8C61\u53F0:2026-09-21T08:40:00+09:00",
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
      applyA2sEvent({
        ...fixtures["power-outage"],
        status: "recovered",
        municipalities: [],
        updatedAt: "2026-09-21T02:00:00.000Z",
      }),
    ).toBe("applied");
    expect(activePowerOutages()).toHaveLength(0);
  });
  it("power-outage: active list orders by household total, unknown totals last", () => {
    expect(applyA2sEvent(fixtures["power-outage"])).toBe("applied");
    const bigger = {
      ...fixtures["power-outage"],
      key: "power-outage:tepco-pg:13",
      prefCode: "13",
      prefName: "\u6771\u4EAC\u90FD",
      totalHouseholds: 5e3,
      totalHouseholdsLabel: "\u7D045,000\u8ED2",
      updatedAt: "2026-09-21T01:00:00.000Z",
    };
    expect(applyA2sEvent(bigger)).toBe("applied");
    expect(activePowerOutages().map((v) => v.prefName)).toEqual(["\u6771\u4EAC\u90FD", "\u5343\u8449\u770C"]);
  });
});
describe("coverage expansion labels and items", () => {
  it("quake-advisory category labels cover the hub's three families", () => {
    expect(quakeAdvisoryCategoryLabel("nankai-temporary")).toBe(
      "\u5357\u6D77\u30C8\u30E9\u30D5\u5730\u9707\u81E8\u6642\u60C5\u5831",
    );
    expect(quakeAdvisoryCategoryLabel("nankai-commentary")).toBe(
      "\u5357\u6D77\u30C8\u30E9\u30D5\u5730\u9707\u95A2\u9023\u89E3\u8AAC\u60C5\u5831",
    );
    expect(quakeAdvisoryCategoryLabel("hokkaido-sanriku")).toBe(
      "\u5317\u6D77\u9053\u30FB\u4E09\u9678\u6C96\u5F8C\u767A\u5730\u9707\u6CE8\u610F\u60C5\u5831",
    );
    expect(quakeAdvisoryCategoryLabel("something-else")).toBe("\u5730\u9707\u95A2\u9023\u60C5\u5831");
  });
  it("quake-advisory colours: \u8B66\u6212 red, attention orange, commentary grey-blue", () => {
    expect(quakeAdvisoryColor({ category: "nankai-temporary", keyword: "\u5DE8\u5927\u5730\u9707\u8B66\u6212" })).toBe(
      "#d32f2f",
    );
    expect(quakeAdvisoryColor({ category: "nankai-temporary", keyword: "\u5DE8\u5927\u5730\u9707\u6CE8\u610F" })).toBe(
      "#ef6c00",
    );
    expect(quakeAdvisoryColor({ category: "hokkaido-sanriku", keyword: null })).toBe("#ef6c00");
    expect(quakeAdvisoryColor({ category: "nankai-commentary", keyword: null })).toBe("#607d8b");
  });
  it("quake-advisory item composes title, keyword meta and text lines", () => {
    const item = quakeAdvisoryItem(a2sQuakeAdvisoryToValue(fixtures["quake-advisory"]));
    expect(item.title).toContain("\u5357\u6D77\u30C8\u30E9\u30D5\u5730\u9707\u81E8\u6642\u60C5\u5831");
    expect(item.meta).toContain("\u30AD\u30FC\u30EF\u30FC\u30C9: \u5DE8\u5927\u5730\u9707\u6CE8\u610F");
    expect(item.lines[0]).toContain("\u767A\u8868\u3055\u308C\u307E\u3057\u305F");
  });
  it("weather-info item composes category, areas and office", () => {
    const item = weatherInfoItem(a2sWeatherInfoToValue(fixtures["weather-info"]));
    expect(item.title).toContain("\u5927\u96E8\u306B\u95A2\u3059\u308B\u5343\u8449\u770C\u6C17\u8C61\u60C5\u5831");
    expect(item.meta).toContain("\u5206\u985E: \u5927\u96E8");
    expect(item.meta).toContain("\u5BFE\u8C61\u5730\u57DF: \u5343\u8449\u770C");
  });
  it("power-outage item shows utility, prefecture, total label and municipalities", () => {
    const item = powerOutageItem(a2sPowerOutageToValue(fixtures["power-outage"]));
    expect(item.title).toBe(
      "\u6771\u4EAC\u96FB\u529B\u30D1\u30EF\u30FC\u30B0\u30EA\u30C3\u30C9 \u5343\u8449\u770C\u306E\u505C\u96FB",
    );
    expect(item.meta).toContain("\u505C\u96FB\u6238\u6570: \u7D041,240\u8ED2");
    expect(item.meta).toContain("\u72B6\u6CC1: \u65B0\u898F\u767A\u751F");
    expect(item.lines[0]).toContain("\u5E02\u539F\u5E02\uFF08\u7D041,200\u8ED2\uFF09");
    expect(item.lines[0]).toContain("\u5343\u8449\u5E02\u4E2D\u592E\u533A\uFF0810\u6238\u672A\u6E80\uFF09");
  });
  it("power-outage municipality line is bounded at 8 with a \u307B\u304BN\u5E02\u533A\u753A\u6751 tail", () => {
    const many = a2sPowerOutageToValue({
      ...fixtures["power-outage"],
      municipalities: Array.from({ length: 11 }, (_, i) => ({
        name: `\u5E02\u533A${i + 1}`,
        households: 100 - i,
        householdsLabel: `\u7D04${100 - i}\u8ED2`,
        lessThan: false,
      })),
    });
    const line = powerOutageMunicipalityLine(many);
    expect(line).toContain("\u307B\u304B3\u5E02\u533A\u753A\u6751");
    expect(line).not.toContain("\u5E02\u533A9");
    expect(powerOutageTransitionLabel("grew")).toBe("\u6238\u6570\u5897\u52A0");
    expect(powerOutageTransitionLabel(null)).toBe("");
  });
  it("telecom-outage: docomo per-prefecture statuses and times carried", () => {
    const v = a2sTelecomOutageToValue(fixtures["telecom-outage"]);
    expect(v.carrier).toBe("docomo");
    expect(v.carrierName).toBe("NTT\u30C9\u30B3\u30E2");
    expect(v.status).toBe("down");
    expect(v.areas).toEqual([
      { name: "\u6771\u4EAC\u90FD", status: "down" },
      { name: "\u5343\u8449\u770C", status: "degraded" },
    ]);
    expect(v.startedAt).toContain("06:00");
    expect(v.endedAt).toBeNull();
    expect(v.reportedAt).toBeNull();
    expect(v.detail).toContain("\u3054\u5229\u7528\u3044\u305F\u3060\u3051\u306A\u3044");
    expect(v.sourceUrl).toContain("docomo.ne.jp");
    expect(a2sTelecomOutageToValue(fixtures.quake)).toBeNull();
  });
  it("telecom-outage: rakuten / softbank rows carry no per-area status", () => {
    for (const [carrier, carrierName] of [
      ["rakuten", "\u697D\u5929\u30E2\u30D0\u30A4\u30EB"],
      ["softbank", "\u30BD\u30D5\u30C8\u30D0\u30F3\u30AF"],
    ]) {
      const v = a2sTelecomOutageToValue({
        ...fixtures["telecom-outage"],
        key: `telecom-outage:${carrier}:1`,
        carrier,
        carrierName,
        status: "degraded",
        areas: [{ name: "\u6771\u4EAC\u90FD\u306E\u4E00\u90E8" }],
        reportedAt: "2026-09-21T07:00:00+09:00",
      });
      expect(v.carrier).toBe(carrier);
      expect(v.status).toBe("degraded");
      expect(v.areas).toEqual([{ name: "\u6771\u4EAC\u90FD\u306E\u4E00\u90E8", status: null }]);
      expect(v.reportedAt).toContain("07:00");
    }
  });
  it("LPGM wording spells out the class ladder (never the shindo scale)", () => {
    const summary = quakeLgSummary({
      maxLgInt: 3,
      category: null,
      areas: [
        { pref: "\u5BAE\u57CE\u770C", name: "\u5BAE\u57CE\u770C\u5317\u90E8", maxLgInt: 3 },
        { pref: "\u5343\u8449\u770C", name: "\u5343\u8449\u770C\u5317\u897F\u90E8", maxLgInt: 2 },
      ],
      stations: [],
    });
    expect(summary).toBe(
      "\u9577\u5468\u671F\u5730\u9707\u52D5: \u6700\u5927\u9577\u5468\u671F\u5730\u9707\u52D5\u968E\u7D1A3\uFF08\u5BAE\u57CE\u770C\u5317\u90E8 \u968E\u7D1A3\u3001\u5343\u8449\u770C\u5317\u897F\u90E8 \u968E\u7D1A2\uFF09",
    );
    expect(eewLgForecastLabel({ lgForecast: { from: 2, to: 3 } })).toBe(
      "\u4E88\u60F3\u9577\u5468\u671F\u5730\u9707\u52D5\u968E\u7D1A2\u301C3",
    );
    expect(eewLgForecastLabel({ lgForecast: { from: 4, to: null } })).toBe(
      "\u4E88\u60F3\u9577\u5468\u671F\u5730\u9707\u52D5\u968E\u7D1A4",
    );
    expect(eewLgForecastLabel({ lgForecast: null })).toBeNull();
  });
});
describe("store semantics (telecom outage)", () => {
  beforeEach(() => resetA2sStore());
  it("telecom-outage: degraded/down upsert; a recovered event closes the carrier entry", () => {
    expect(applyA2sEvent(fixtures["telecom-outage"])).toBe("applied");
    expect(activeTelecomOutages()).toHaveLength(1);
    expect(
      applyA2sEvent({ ...fixtures["telecom-outage"], status: "degraded", updatedAt: "2026-09-21T01:00:00.000Z" }),
    ).toBe("applied");
    expect(activeTelecomOutages()).toHaveLength(1);
    expect(activeTelecomOutages()[0].status).toBe("degraded");
    expect(
      applyA2sEvent({
        ...fixtures["telecom-outage"],
        status: "recovered",
        endedAt: "2026-09-21T09:00:00+09:00",
        updatedAt: "2026-09-21T02:00:00.000Z",
      }),
    ).toBe("applied");
    expect(activeTelecomOutages()).toHaveLength(0);
  });
  it("telecom-outage: active list orders down before degraded, then carrier", () => {
    const rakuten = {
      ...fixtures["telecom-outage"],
      key: "telecom-outage:rakuten:1",
      carrier: "rakuten",
      carrierName: "\u697D\u5929\u30E2\u30D0\u30A4\u30EB",
      status: "degraded",
      areas: [{ name: "\u6771\u4EAC\u90FD\u306E\u4E00\u90E8" }],
      updatedAt: "2026-09-21T01:00:00.000Z",
    };
    const softbank = {
      ...fixtures["telecom-outage"],
      key: "telecom-outage:softbank:1",
      carrier: "softbank",
      carrierName: "\u30BD\u30D5\u30C8\u30D0\u30F3\u30AF",
      status: "down",
      areas: [{ name: "\u5927\u962A\u5E9C\u306E\u4E00\u90E8" }],
      updatedAt: "2026-09-21T01:30:00.000Z",
    };
    expect(applyA2sEvent(rakuten)).toBe("applied");
    expect(applyA2sEvent(softbank)).toBe("applied");
    expect(applyA2sEvent(fixtures["telecom-outage"])).toBe("applied");
    expect(activeTelecomOutages().map((v) => v.carrier)).toEqual(["docomo", "softbank", "rakuten"]);
  });
});
describe("telecom outage labels and items", () => {
  it("status labels use the carriers' phrasing", () => {
    expect(telecomOutageStatusLabel("down")).toBe("\u5229\u7528\u4E0D\u53EF");
    expect(telecomOutageStatusLabel("degraded")).toBe("\u5229\u7528\u3057\u3065\u3089\u3044");
    expect(telecomOutageStatusLabel("recovered")).toBe("\u5FA9\u65E7");
  });
  it("item shows carrier, status, detail, areas with per-area status and times", () => {
    const item = telecomOutageItem(a2sTelecomOutageToValue(fixtures["telecom-outage"]));
    expect(item.title).toBe("NTT\u30C9\u30B3\u30E2\u306E\u901A\u4FE1\u969C\u5BB3\uFF08\u5229\u7528\u4E0D\u53EF\uFF09");
    expect(item.color).toBe("#00838f");
    expect(item.meta).toContain("\u767A\u751F\u6642\u523B:");
    expect(item.lines[0]).toContain("\u3054\u5229\u7528\u3044\u305F\u3060\u3051\u306A\u3044");
    expect(item.lines[1]).toBe(
      "\u5F71\u97FF\u30A8\u30EA\u30A2: \u6771\u4EAC\u90FD\uFF08\u5229\u7528\u4E0D\u53EF\uFF09\u3001\u5343\u8449\u770C\uFF08\u5229\u7528\u3057\u3065\u3089\u3044\uFF09",
    );
  });
  it("area line is bounded at 10 with a \u307B\u304BN\u30A8\u30EA\u30A2 tail; bare names when no per-area status", () => {
    const many = a2sTelecomOutageToValue({
      ...fixtures["telecom-outage"],
      carrier: "rakuten",
      carrierName: "\u697D\u5929\u30E2\u30D0\u30A4\u30EB",
      areas: Array.from({ length: 12 }, (_, i) => ({ name: `\u30A8\u30EA\u30A2${i + 1}` })),
    });
    const line = telecomOutageAreaLine(many);
    expect(line).toContain("\u307B\u304B2\u30A8\u30EA\u30A2");
    expect(line).not.toContain("\u30A8\u30EA\u30A211");
    expect(line).toContain("\u30A8\u30EA\u30A21\u3001");
  });
});
describe("converters (parity expansion kinds)", () => {
  it("forecast: daily telegram carries category, areas, office; text may be empty", () => {
    const v = a2sForecastToValue(fixtures.forecast);
    expect(v.category).toBe("daily");
    expect(v.office).toBe("\u798F\u5CF6\u5730\u65B9\u6C17\u8C61\u53F0");
    expect(v.title).toBe("\u798F\u5CF6\u770C\u5E9C\u770C\u5929\u6C17\u4E88\u5831");
    expect(v.areas).toEqual(["\u4E2D\u901A\u308A", "\u6D5C\u901A\u308A", "\u4F1A\u6D25"]);
    expect(v.text).toBe("");
    expect(v.validUntil).toBeNull();
    expect(a2sForecastToValue(fixtures.quake)).toBeNull();
  });
  it("forecast overview: the body text is the telegram's content", () => {
    const v = a2sForecastToValue(parityFixtures["forecast-overview"]);
    expect(v.category).toBe("overview");
    expect(v.areas).toEqual([]);
    expect(v.text).toContain("\u5317\u6D77\u9053\u4ED8\u8FD1\u306F");
  });
  it("outlook: seasonal telegram carries headline and probability text", () => {
    const v = a2sOutlookToValue(fixtures.outlook);
    expect(v.category).toBe("seasonal");
    expect(v.title).toBe("\u6C96\u7E04\u5730\u65B9\uFF11\u304B\u6708\u4E88\u5831");
    expect(v.headline).toContain("\u6C17\u6E29\u304C\u304B\u306A\u308A\u9AD8\u304F\u306A\u308B\u898B\u8FBC\u307F");
    expect(v.text).toContain("\u9AD8\u3044\u78BA\u7387\uFF18\uFF10\uFF05");
    expect(v.targetDateTime).toContain("2026-12-05");
    expect(a2sOutlookToValue(fixtures.quake)).toBeNull();
  });
  it("outlook possibility: headline falls back to the title when the telegram has no body", () => {
    const v = a2sOutlookToValue(parityFixtures["outlook-possibility"]);
    expect(v.category).toBe("possibility");
    expect(v.title).toContain("\u65E9\u671F\u6CE8\u610F\u60C5\u5831");
    expect(v.text).toBe("");
  });
  it("marine-warning: local telegram keeps warning kinds and their sea areas in order", () => {
    const v = a2sMarineWarningToValue(fixtures["marine-warning"]);
    expect(v.category).toBe("local");
    expect(v.office).toBe("\u51FD\u9928\u5730\u65B9\u6C17\u8C61\u53F0");
    expect(v.warnings).toHaveLength(9);
    expect(v.warnings[0]).toEqual({
      name: "\u6D77\u4E0A\u66B4\u98A8\u8B66\u5831",
      code: "22",
      areas: ["\u5317\u6D77\u9053\u6771\u65B9\u6D77\u4E0A"],
    });
    expect(v.warnings[1].areas).toEqual(["\u91E7\u8DEF\u6C96"]);
    expect(v.validUntil).toContain("2026-12-04");
    expect(a2sMarineWarningToValue(fixtures.quake)).toBeNull();
  });
  it("marine-warning general: issued by \u6C17\u8C61\u5E81\u672C\u5E81 with wide-area warnings", () => {
    const v = a2sMarineWarningToValue(parityFixtures["marine-warning-general"]);
    expect(v.category).toBe("general");
    expect(v.title).toBe("\u5168\u822C\u6D77\u4E0A\u8B66\u5831");
    expect(v.warnings.some((w) => w.name === "\u6D77\u4E0A\u7740\u6C37\u8B66\u5831")).toBe(true);
  });
  it("marine-forecast: a telegram may carry no warnings in force", () => {
    const v = a2sMarineForecastToValue(fixtures["marine-forecast"]);
    expect(v.office).toBe("\u9E7F\u5150\u5CF6\u5730\u65B9\u6C17\u8C61\u53F0");
    expect(v.areas).toContain("\u65E5\u5411\u7058");
    expect(v.warnings).toEqual([]);
    expect(a2sMarineForecastToValue(fixtures.quake)).toBeNull();
  });
  it("fdma-report: damage figures keep blank cells null and explicit values numeric", () => {
    const v = a2sFdmaReportToValue(fixtures["fdma-report"]);
    expect(v.titleCore).toBe(
      "\u5341\u52DD\u5730\u65B9\u5357\u90E8\u3092\u9707\u6E90\u3068\u3059\u308B\u5730\u9707\u306B\u3088\u308B\u88AB\u5BB3\u53CA\u3073\u6D88\u9632\u6A5F\u95A2\u7B49\u306E\u5BFE\u5FDC\u72B6\u6CC1",
    );
    expect(v.reportNo).toBe(6);
    expect(v.issuer).toBe("\u6D88\u9632\u5E81\u5FDC\u6025\u5BFE\u7B56\u5BA4");
    expect(v.damagePrefectures).toHaveLength(1);
    expect(v.damagePrefectures[0].name).toBe("\u5317\u6D77\u9053");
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
    const v = a2sFdmaReportToValue(parityFixtures["fdma-report-rich"]);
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
    const v = a2sTideToValue(fixtures.tide);
    expect(v.stationName).toBe("\u5343\u8449");
    expect(v.operatorName).toBe("\u6D77\u4E0A\u4FDD\u5B89\u5E81");
    expect(v.levelCm).toBe(24);
    expect(v.departureCm).toBe(-5);
    expect(v.standardLevel4Cm).toBe(310);
    expect(v.standardState).toBe("below");
    expect(a2sTideToValue(fixtures.quake)).toBeNull();
  });
  it("tide warning station: above-level4 state and a large positive departure", () => {
    const v = a2sTideToValue(parityFixtures["tide-warning"]);
    expect(v.stationName).toBe("\u5357\u98A8\u6CCA");
    expect(v.standardState).toBe("above-level4");
    expect(v.departureCm).toBe(211);
    expect(v.standardLevel5Cm).toBe(260);
  });
  it("lightning: prefecture aggregate carries municipalities and level counts", () => {
    const v = a2sLightningToValue(fixtures.lightning);
    expect(v.prefName).toBe("\u9CE5\u53D6\u770C");
    expect(v.maxLevel).toBe(1);
    expect(v.maxLevelName).toBe("\u96F7\u53EF\u80FD\u6027\u3042\u308A");
    expect(v.municipalities).toEqual([{ code: "31201", name: "\u9CE5\u53D6\u5E02", maxLevel: 1, meshCount: 10 }]);
    expect(v.levelCounts).toEqual({ 1: 10 });
    expect(v.released).toBe(false);
    expect(a2sLightningToValue(fixtures.quake)).toBeNull();
  });
});
describe("store semantics (parity expansion kinds)", () => {
  beforeEach(() => resetA2sStore());
  it("telegram kinds are retained newest-first", () => {
    expect(applyA2sEvent(fixtures.forecast)).toBe("applied");
    expect(applyA2sEvent(fixtures.outlook)).toBe("applied");
    expect(applyA2sEvent(fixtures["marine-warning"])).toBe("applied");
    expect(applyA2sEvent(fixtures["marine-forecast"])).toBe("applied");
    expect(recentForecasts()[0].office).toBe("\u798F\u5CF6\u5730\u65B9\u6C17\u8C61\u53F0");
    expect(recentOutlooks()[0].category).toBe("seasonal");
    expect(recentMarineWarnings()[0].office).toBe("\u51FD\u9928\u5730\u65B9\u6C17\u8C61\u53F0");
    expect(recentMarineForecasts()[0].office).toBe("\u9E7F\u5150\u5CF6\u5730\u65B9\u6C17\u8C61\u53F0");
    const older = {
      ...fixtures.forecast,
      key: "forecast:VPFD51:\u798F\u5CF6\u5730\u65B9\u6C17\u8C61\u53F0:2026-12-03T05:00:00+09:00",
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
    const next = {
      ...fixtures["fdma-report"],
      reportNo: 7,
      title:
        "\u5341\u52DD\u5730\u65B9\u5357\u90E8\u3092\u9707\u6E90\u3068\u3059\u308B\u5730\u9707\u306B\u3088\u308B\u88AB\u5BB3\u53CA\u3073\u6D88\u9632\u6A5F\u95A2\u7B49\u306E\u5BFE\u5FDC\u72B6\u6CC1\uFF08\u7B2C7\u5831\uFF09",
      publishedAt: "2026-05-08T14:00:00+09:00",
      updatedAt: "2026-12-03T06:00:00.000Z",
    };
    expect(applyA2sEvent(next)).toBe("applied");
    expect(recentFdmaReports()).toHaveLength(1);
    expect(recentFdmaReports()[0].reportNo).toBe(7);
  });
  it("lightning: active while reported; a released event removes the prefecture", () => {
    expect(applyA2sEvent(fixtures.lightning)).toBe("applied");
    expect(activeLightning()).toHaveLength(1);
    const released = {
      ...fixtures.lightning,
      maxLevel: 0,
      maxLevelName: "\u6D3B\u52D5\u306A\u3057",
      municipalities: [],
      meshCount: 0,
      levelCounts: {},
      released: true,
      updatedAt: "2026-12-03T06:00:00.000Z",
    };
    expect(applyA2sEvent(released)).toBe("applied");
    expect(activeLightning()).toHaveLength(0);
  });
  it("tide: the newest observation per station wins; warning stations sort first", () => {
    expect(applyA2sEvent(fixtures.tide)).toBe("applied");
    expect(applyA2sEvent(parityFixtures["tide-warning"])).toBe("applied");
    expect(tideStations()).toHaveLength(2);
    expect(tideStations()[0].stationName).toBe("\u5357\u98A8\u6CCA");
    expect(tideStations()[0].standardState).toBe("above-level4");
    expect(applyA2sEvent({ ...fixtures.tide, levelCm: 40, updatedAt: "2026-12-03T06:00:00.000Z" })).toBe("applied");
    expect(tideStations()).toHaveLength(2);
    expect(tideStations().find((v) => v.stationName === "\u5343\u8449").levelCm).toBe(40);
  });
  it("tide events do not advance the REST recovery cursor (like river/dam)", () => {
    expect(applyA2sEvent(fixtures.tide)).toBe("applied");
    expect(applyA2sEvent(fixtures.quake)).toBe("applied");
    expect(applyA2sEvent(fixtures.quake)).toBe("duplicate");
  });
});
describe("parity expansion labels and items", () => {
  it("category labels cover the hub's telegram families", () => {
    expect(forecastCategoryLabel("daily")).toBe("\u5E9C\u770C\u5929\u6C17\u4E88\u5831");
    expect(forecastCategoryLabel("overview")).toBe("\u5929\u6C17\u6982\u6CC1");
    expect(forecastCategoryLabel("weekly")).toBe("\u9031\u9593\u5929\u6C17\u4E88\u5831");
    expect(outlookCategoryLabel("possibility")).toBe("\u65E9\u671F\u6CE8\u610F\u60C5\u5831");
    expect(outlookCategoryLabel("early-weather")).toBe("\u65E9\u671F\u5929\u5019\u60C5\u5831");
    expect(outlookCategoryLabel("seasonal")).toBe("\u5B63\u7BC0\u4E88\u5831");
    expect(outlookCategoryLabel("two-week")).toBe("2\u9031\u9593\u6C17\u6E29\u4E88\u5831");
    expect(marineWarningCategoryLabel("general")).toBe("\u5168\u822C\u6D77\u4E0A\u8B66\u5831");
    expect(marineWarningCategoryLabel("local")).toBe("\u5730\u65B9\u6D77\u4E0A\u8B66\u5831");
  });
  it("forecast item is the weather-info clone: title, category meta, headline/text lines", () => {
    const item = forecastItem(a2sForecastToValue(fixtures.forecast));
    expect(item.title).toBe("\u798F\u5CF6\u770C\u5E9C\u770C\u5929\u6C17\u4E88\u5831");
    expect(item.meta).toContain("\u5206\u985E: \u5E9C\u770C\u5929\u6C17\u4E88\u5831");
    expect(item.meta).toContain(
      "\u5BFE\u8C61\u5730\u57DF: \u4E2D\u901A\u308A\u3001\u6D5C\u901A\u308A\u3001\u4F1A\u6D25",
    );
    const overview = forecastItem(a2sForecastToValue(parityFixtures["forecast-overview"]));
    expect(overview.lines.some((l) => l.includes("\u5317\u6D77\u9053\u4ED8\u8FD1\u306F"))).toBe(true);
  });
  it("outlook item shows the category label and the telegram text", () => {
    const item = outlookItem(a2sOutlookToValue(fixtures.outlook));
    expect(item.title).toBe("\u6C96\u7E04\u5730\u65B9\uFF11\u304B\u6708\u4E88\u5831");
    expect(item.meta).toContain("\u5206\u985E: \u5B63\u7BC0\u4E88\u5831");
    expect(item.lines[0]).toContain("\u6C17\u6E29\u304C\u304B\u306A\u308A\u9AD8\u304F\u306A\u308B\u898B\u8FBC\u307F");
    expect(item.lines.some((l) => l.includes("\u9AD8\u3044\u78BA\u7387\uFF18\uFF10\uFF05"))).toBe(true);
  });
  it("marine-warning item lists each warning kind with its sea areas", () => {
    const item = marineWarningItem(a2sMarineWarningToValue(fixtures["marine-warning"]));
    expect(item.title).toBe("\u51FD\u9928\u6D77\u4E0A\u6C17\u8C61");
    expect(item.meta).toContain("\u5206\u985E: \u5730\u65B9\u6D77\u4E0A\u8B66\u5831");
    expect(item.meta).toContain("\u6709\u52B9\u671F\u9650:");
    expect(
      item.lines.some((l) => l === "\u6D77\u4E0A\u66B4\u98A8\u8B66\u5831: \u5317\u6D77\u9053\u6771\u65B9\u6D77\u4E0A"),
    ).toBe(true);
    expect(item.lines.some((l) => l.startsWith("\u6D77\u4E0A\u5F37\u98A8\u8B66\u5831: \u91E7\u8DEF\u6C96"))).toBe(true);
  });
  it("marine-forecast item shows forecast areas and no warning lines when none are in force", () => {
    const item = marineForecastItem(a2sMarineForecastToValue(fixtures["marine-forecast"]));
    expect(item.title).toBe("\u9E7F\u5150\u5CF6\u6D77\u4E0A\u6C17\u8C61");
    expect(item.meta).toContain("\u5BFE\u8C61\u6D77\u57DF: \u65E5\u5411\u7058");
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
    const item = lightningItem(a2sLightningToValue(fixtures.lightning));
    expect(item.title).toBe("\u9CE5\u53D6\u770C \u96F7\u53EF\u80FD\u6027\u3042\u308A");
    expect(item.color).toBe("#faf500");
    expect(item.lines[0]).toBe(
      "\u6D3B\u52D5\u306E\u3042\u308B\u5E02\u533A\u753A\u6751: \u9CE5\u53D6\u5E02\uFF08\u6D3B\u52D5\u5EA61\uFF09",
    );
    const wide = lightningItem(a2sLightningToValue(parityFixtures["lightning-wide"]));
    expect(wide.lines[0]).toContain("\u307B\u304B9\u5E02\u533A\u753A\u6751");
    expect(wide.lines.some((l) => l.startsWith("\u6D3B\u52D5\u5EA6\u5225\u30E1\u30C3\u30B7\u30E5\u6570:"))).toBe(true);
    expect(lightningMunicipalityLine(a2sLightningToValue(fixtures.lightning))).toContain("\u9CE5\u53D6\u5E02");
  });
  it("tide standard-state labels and colours follow the warning ladder", () => {
    expect(tideStandardStateLabel("above-level5")).toBe("\u7279\u5225\u8B66\u5831\u57FA\u6E96\u8D85\u904E");
    expect(tideStandardStateLabel("above-level4")).toBe("\u8B66\u5831\u57FA\u6E96\u8D85\u904E");
    expect(tideStandardStateLabel("below")).toBe("\u57FA\u6E96\u672A\u6E80");
    expect(tideStandardStateLabel("unknown")).toBe("\u57FA\u6E96\u306A\u3057");
    expect(tideStandardStateColor("above-level5")).toBe("#8e24aa");
    expect(tideStandardStateColor("above-level4")).toBe("#d32f2f");
    expect(tideStandardStateColor("below")).toBe("#0288d1");
  });
  it("fdma figure cells distinguish unreported (\u2015) from an explicit zero", () => {
    expect(fdmaFigure(null)).toBe("\u2015");
    expect(fdmaFigure(0)).toBe("0");
    expect(fdmaFigure(1240)).toBe("1,240");
  });
});
describe("road closures", () => {
  beforeEach(() => resetA2sStore());
  it("converts an MLIT closure keeping prefecture, period and cause", () => {
    const v = a2sRoadClosureToValue(fixtures["road-closure"]);
    expect(v.provider).toBe("mlit");
    expect(v.administrator).toBe("\u56FD\u571F\u4EA4\u901A\u7701");
    expect(v.roadName).toBe("\u56FD\u9053439\u53F7");
    expect(v.prefecture).toBe("\u5FB3\u5CF6\u770C");
    expect(v.category).toBe("planned-work");
    expect(v.causeText).toBe("\u9053\u8DEF\u5DE5\u4E8B");
    expect(v.status).toBe("active");
    expect(v.startedAt).toBe("2026-12-04T09:30:00+09:00");
    expect(v.liftPlannedAt).toBe("2026-12-04T10:10:00+09:00");
    expect(v.announcedAt).toBeNull();
    expect(v.lengthKm).toBe(0);
    expect(v.updatedAt).toBe("2026-12-04T01:30:57.715Z");
  });
  it("converts an RSS closure with no prefecture and announcement time only", () => {
    const v = a2sRoadClosureToValue(parityFixtures["road-closure-rss"]);
    expect(v.provider).toBe("nexco-east-rss");
    expect(v.routeCode).toBe("E5");
    expect(v.direction).toBe("\u4E21\u65B9\u5411");
    expect(v.prefecture).toBeNull();
    expect(v.startedAt).toBeNull();
    expect(v.liftPlannedAt).toBeNull();
    expect(v.announcedAt).toBe("2026-12-02T17:28:44+09:00");
    expect(v.sectionStart).toBe("\u9577\u4E07\u90E8IC");
    expect(v.sectionEnd).toBe("\u8C4A\u6D66IC");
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
    expect(applyA2sEvent(fixtures["road-closure"])).toBe("applied");
    expect(roadClosureRecordCount()).toBe(1);
    expect(recentLiftedRoadClosures()).toHaveLength(0);
  });
  it("orders the active list by prefecture, road name and section, prefecture-less last", () => {
    applyA2sEvent(fixtures["road-closure"]);
    applyA2sEvent(parityFixtures["road-closure-rss"]);
    expect(activeRoadClosures().map((v) => v.roadName)).toEqual([
      "\u56FD\u9053439\u53F7",
      "\u9053\u592E\u81EA\u52D5\u8ECA\u9053",
    ]);
  });
  it("category labels cover every hub category", () => {
    expect(roadClosureCategoryLabel("accident")).toBe("\u4E8B\u6545");
    expect(roadClosureCategoryLabel("debris")).toBe("\u843D\u4E0B\u7269");
    expect(roadClosureCategoryLabel("vehicle")).toBe("\u6545\u969C\u8ECA");
    expect(roadClosureCategoryLabel("emergency-work")).toBe("\u7DCA\u6025\u5DE5\u4E8B");
    expect(roadClosureCategoryLabel("weather-disaster")).toBe("\u6C17\u8C61\u30FB\u707D\u5BB3");
    expect(roadClosureCategoryLabel("planned-work")).toBe("\u8A08\u753B\u5DE5\u4E8B");
    expect(roadClosureCategoryLabel("other")).toBe("\u305D\u306E\u4ED6");
    expect(roadClosureCategoryLabel("unknown")).toBe("\u305D\u306E\u4ED6");
  });
  it("item collapses the MLIT title line breaks and shows prefecture, section, cause and period", () => {
    const item = roadClosureItem(a2sRoadClosureToValue(fixtures["road-closure"]));
    expect(item.title).toBe(
      "\u56FD\u9053439\u53F7 \u4E09\u597D\u5E02\u843D\u5408\u6A4B\u6771 \u901A\u884C\u6B62\uFF08\u9053\u8DEF\u5DE5\u4E8B\uFF09",
    );
    expect(item.color).toBe("#ff8f00");
    expect(item.meta).toContain("\u90FD\u9053\u5E9C\u770C: \u5FB3\u5CF6\u770C");
    expect(item.meta).toContain("\u533A\u9593: \u4E09\u597D\u5E02\u843D\u5408\u6A4B\u6771");
    expect(item.meta).toContain("\u539F\u56E0: \u9053\u8DEF\u5DE5\u4E8B\uFF08\u8A08\u753B\u5DE5\u4E8B\uFF09");
    expect(item.meta).toContain("\u898F\u5236\u958B\u59CB: 12/4 09:30");
    expect(item.meta).toContain("\u89E3\u9664\u4E88\u5B9A: 12/4 10:10");
    expect(item.meta).toContain("\u7BA1\u7406: \u56FD\u571F\u4EA4\u901A\u7701");
    expect(item.meta).not.toContain("\u5EF6\u9577");
  });
  it("item marks a lifted closure with \uFF08\u89E3\u9664\uFF09 and the finished grey", () => {
    const lifted = a2sRoadClosureToValue({ ...fixtures["road-closure"], status: "lifted" });
    const item = roadClosureItem(lifted);
    expect(item.title).toBe(
      "\u56FD\u9053439\u53F7 \u4E09\u597D\u5E02\u843D\u5408\u6A4B\u6771 \u901A\u884C\u6B62\uFF08\u9053\u8DEF\u5DE5\u4E8B\uFF09\uFF08\u89E3\u9664\uFF09",
    );
    expect(item.color).toBe("#78909c");
  });
  it("RSS item shows direction and announcement time without a prefecture", () => {
    const item = roadClosureItem(a2sRoadClosureToValue(parityFixtures["road-closure-rss"]));
    expect(item.title).toContain("\u9053\u592E\u81EA\u52D5\u8ECA\u9053");
    expect(item.meta).toContain("\u533A\u9593: \u9577\u4E07\u90E8IC\uFF5E\u8C4A\u6D66IC");
    expect(item.meta).toContain("\u65B9\u5411: \u4E21\u65B9\u5411");
    expect(item.meta).toContain("\u767A\u8868: 12/2 17:28");
    expect(item.meta).not.toContain("\u90FD\u9053\u5E9C\u770C");
    expect(item.meta).not.toContain("\u898F\u5236\u958B\u59CB");
  });
});
describe("refreshA2sRoadClosureEvents", () => {
  beforeEach(() => resetA2sStore());
  function mockHub(events) {
    const urls = [];
    const original = globalThis.fetch;
    globalThis.fetch = async (input) => {
      urls.push(String(input));
      return { ok: true, status: 200, json: async () => ({ events }) };
    };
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
    globalThis.fetch = async () => {
      throw new Error("down");
    };
    try {
      await expect(refreshA2sRoadClosureEvents(parseA2sConfig("/api/a2s"))).resolves.toBe(false);
    } finally {
      globalThis.fetch = original;
    }
    expect(roadClosureRecordCount()).toBe(0);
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
