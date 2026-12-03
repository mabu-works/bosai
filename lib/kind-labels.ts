/* bosai — per-kind display canon for the advisory kinds.
   Colours and labels follow the Aegis Discord bot's embed canon
   (aegis-bot src/embeds/*.ts), adopted in the family unification
   stage 3 so the web surface reads the same severity language as
   the bot: flood severity ladders, evacuation alert-level colours
   (the official L3 red / L4 purple / L5 black), river state colours,
   heat levels, and the fixed colours of the telegram-style kinds.
   The bot uses Discord embed colours (numbers); here they are CSS
   hex strings of the same values.
   This module also defines the generic advisory item shape the
   dashboard renders for every non-quake kind: a coloured chip, a
   title, a meta line (times / offices) and body lines. */

import type {
  DamValue,
  EewValue,
  EvacuationValue,
  FdmaDamageFiguresValue,
  FloodValue,
  ForecastValue,
  HeatValue,
  LightningValue,
  LinearRainValue,
  MarineForecastValue,
  MarineWarningEntryValue,
  MarineWarningValue,
  OutlookValue,
  PowerOutageValue,
  QuakeAdvisoryValue,
  RoadClosureValue,
  TelecomOutageValue,
  QuakeLgValue,
  RecordRainValue,
  RiverValue,
  SedimentValue,
  TideValue,
  TornadoValue,
  VolcanoValue,
  WeatherInfoValue,
} from "./a2s";
import { fmtTime, parseJstTime } from "./core";

// 🕐 Issue-time meta fragment. Hub report times arrive either as
// JST text ("2026/11/30 13:00:00") or ISO 8601 with an offset; both
// render as "発表日時: M/D HH:mm" (the raw string when unparsable).
export function issuedMeta(reportDatetime: string): string {
  if (!reportDatetime) return "";
  const d = parseJstTime(reportDatetime) ?? new Date(reportDatetime);
  if (Number.isNaN(d.getTime())) return `発表日時: ${reportDatetime}`;
  return `発表日時: ${fmtTime(d)}`;
}

// ==========================================
// 🏷️ Kind names
// ==========================================
export const KIND_LABELS: Record<string, string> = {
  quake: "地震情報",
  eew: "緊急地震速報",
  tsunami: "津波情報",
  warning: "気象警報・注意報",
  typhoon: "台風情報",
  flood: "指定河川洪水予報",
  sediment: "土砂災害警戒情報",
  tornado: "竜巻注意情報",
  "record-rain": "記録的短時間大雨情報",
  "linear-rain": "顕著な大雨に関する情報",
  volcano: "火山情報",
  river: "河川情報",
  dam: "ダム情報",
  heat: "熱中症警戒アラート",
  evacuation: "避難情報",
  "quake-advisory": "地震関連の臨時・解説情報",
  "weather-info": "気象情報",
  "power-outage": "停電情報",
  "telecom-outage": "通信障害情報",
  tide: "潮位観測情報",
  lightning: "雷活動度",
  "fdma-report": "災害被害報",
  "marine-warning": "海上警報",
  "marine-forecast": "海上予報",
  forecast: "天気予報",
  outlook: "見通し情報",
  "road-closure": "道路規制情報",
};

// ==========================================
// 🏃 Evacuation (bot: src/embeds/evacuation.ts)
// ==========================================
// ⚠️ Alert-level names (3=高齢者等避難 / 4=避難指示 / 5=緊急安全確保).
export function evacuationLevelLabel(level: number): string {
  switch (level) {
    case 3:
      return "レベル3 高齢者等避難";
    case 4:
      return "レベル4 避難指示";
    case 5:
      return "レベル5 緊急安全確保";
    default:
      return `レベル${level}`;
  }
}

// 🎨 Official alert-level colours (3 red / 4 purple / 5 near-black);
// an order whose level cannot be read takes the warning orange, a
// lift takes the "finished" grey — all identical to the bot.
export function evacuationColor(v: Pick<EvacuationValue, "status" | "maxLevel">): string {
  if (v.status === "lifted") return "#78909c";
  switch (v.maxLevel) {
    case 5:
      return "#212121";
    case 4:
      return "#8e24aa";
    case 3:
      return "#d32f2f";
    default:
      return "#ef6c00";
  }
}

// 🏃 Section title for one municipality (bot: 「避難情報 <都道府県><市区町村>」,
// lifts read 「避難情報 解除 …」).
export function evacuationTitle(v: EvacuationValue): string {
  const place = `${v.prefName}${v.cityName}`;
  return v.status === "lifted" ? `避難情報 解除 ${place}` : `避難情報 ${place}`;
}

// 🔗 Source label by origin (bot rule): official portal data names
// the prefecture's portal; the non-official fallback names the
// medium itself, so it is never mistaken for an official release.
export function evacuationSourceLabel(v: Pick<EvacuationValue, "official" | "prefName">): string {
  return v.official ? `${v.prefName}防災ポータル` : "Yahoo!天気・災害";
}

// 📋 District lines, capped like the bot (10 + ほかN地区）.
export const EVACUATION_DISTRICT_LIMIT = 10;
export function evacuationDistrictLines(v: EvacuationValue, limit = EVACUATION_DISTRICT_LIMIT): string[] {
  return v.districts.slice(0, limit).map((d) => (d.category ? `${d.name}（${d.category}）` : d.name));
}

// ==========================================
// 🌊 Flood (bot: src/embeds/flood.ts)
// ==========================================
export function floodColor(v: Pick<FloodValue, "severity" | "cancelled">): string {
  if (v.cancelled || v.severity <= 0) return "#43a047";
  if (v.severity >= 5) return "#8e24aa";
  if (v.severity === 4) return "#d32f2f";
  if (v.severity === 3) return "#ef6c00";
  return "#f9a825";
}

// 📍 Station status lines (bot: top 8, name / 水位 / condition).
export function floodStationLines(v: FloodValue, limit = 8): string[] {
  return v.stations.slice(0, limit).map((s) => {
    const parts = [s.name];
    if (s.waterLevel) parts.push(`水位 ${s.waterLevel}m`);
    if (s.condition) parts.push(s.condition);
    return parts.join(" / ");
  });
}

// ==========================================
// 🏔️ Sediment (bot: src/embeds/sediment.ts)
// ==========================================
export const SEDIMENT_COLOR = "#d32f2f";

// ==========================================
// 🌪️🌧️ Telegram-style kinds (fixed bot colours)
// ==========================================
export const TORNADO_COLOR = "#e64a19";
export const RECORD_RAIN_COLOR = "#5e35b1";
export const LINEAR_RAIN_COLOR = "#5e35b1";

// 🌧️ Rainfall provenance wording (bot: rainfallTypeLabel). The
// distinction is in the telegram's own phrasing: 「付近で約」 is
// analysed rainfall, a bare figure is an observation.
export function rainfallTypeLabel(type: RecordRainValue["rainfallType"]): string {
  if (type === "observed") return "観測";
  if (type === "analysis") return "解析雨量";
  return "";
}

// ==========================================
// 🌋 Volcano (bot: src/embeds/volcano.ts)
// ==========================================
export function volcanoColor(v: Pick<VolcanoValue, "category" | "level">): string {
  if (v.category === "噴火速報") return "#d32f2f";
  if (v.level !== null && v.level >= 4) return "#d32f2f";
  if (v.level !== null && v.level >= 3) return "#ef6c00";
  if (v.category === "噴火警報・予報") return "#ef6c00";
  return "#607d8b";
}

export function volcanoLevelLabel(v: Pick<VolcanoValue, "level" | "levelName">): string {
  if (v.level === null) return "";
  return v.levelName ? `レベル${v.level}（${v.levelName}）` : `レベル${v.level}`;
}

// ==========================================
// 🏞️ River / dam (bot: src/embeds/river.ts / dam.ts)
// ==========================================
export function riverColor(stateSeverity: number): string {
  if (stateSeverity >= 5) return "#8e24aa";
  if (stateSeverity === 4) return "#d32f2f";
  if (stateSeverity === 3) return "#e64a19";
  if (stateSeverity === 2) return "#ef6c00";
  if (stateSeverity === 1) return "#f9a825";
  if (stateSeverity < 0) return "#757575";
  return "#42a5f5";
}

// 🌊 The configured threshold levels on one line (bot:
// riverThresholdLine; only the levels that are set appear).
export function riverThresholdLine(v: RiverValue): string {
  const t = v.thresholds;
  const parts: string[] = [];
  if (t.standby !== null) parts.push(`水防団待機 ${t.standby}m`);
  if (t.caution !== null) parts.push(`氾濫注意 ${t.caution}m`);
  if (t.refuge !== null) parts.push(`避難判断 ${t.refuge}m`);
  if (t.danger !== null) parts.push(`氾濫危険 ${t.danger}m`);
  if (t.flood !== null) parts.push(`氾濫発生 ${t.flood}m`);
  return parts.join(" / ");
}

export function damColor(v: Pick<DamValue, "discharging">): string {
  return v.discharging ? "#ef6c00" : "#42a5f5";
}

// ==========================================
// 🌡️ Heat (bot: src/embeds/heat.ts)
// ==========================================
export function heatColor(level: number): string {
  if (level >= 3) return "#8e24aa";
  if (level === 2) return "#d32f2f";
  if (level === 1) return "#ef6c00";
  return "#757575";
}

// 🕐 Target days (today / tomorrow) that carry the alert.
export function heatTargetLine(v: HeatValue): string {
  const parts: string[] = [];
  if (v.target1.flag >= 1) parts.push(`当日（${v.target1.date}）`);
  if (v.target2.flag >= 1) parts.push(`翌日（${v.target2.date}）`);
  return parts.join(" / ");
}

// ==========================================
// 📳 Long-period ground motion (LPGM)
// ==========================================
// 📳 The LPGM class is a plain integer 1–4 on its own ladder (hub
// types, VXSE62 / VXSE43/45). It is never a shindo scale code: the
// wording always spells out 長周期地震動階級 so the two ladders
// cannot be confused on the page.
export function lgClassLabel(lgInt: number): string {
  return `長周期地震動階級${lgInt}`;
}

// 📳 One-line summary of an observed-LPGM block for list surfaces:
// the maximum class plus the strongest areas, bounded like the
// bot's district caps (top entries + ほかN区域）.
export const QUAKE_LG_AREA_LIMIT = 5;
export function quakeLgSummary(lg: QuakeLgValue, limit = QUAKE_LG_AREA_LIMIT): string {
  const areas = [...lg.areas].sort((a, b) => b.maxLgInt - a.maxLgInt);
  const shown = areas.slice(0, limit);
  const rest = areas.length - shown.length;
  const areaText = shown.map((a) => `${a.name} 階級${a.maxLgInt}`).join("、");
  return `長周期地震動: 最大${lgClassLabel(lg.maxLgInt)}${areaText ? `（${areaText}${rest > 0 ? ` ほか${rest}区域` : ""}）` : ""}`;
}

// 📳 The EEW predicted-LPGM line (event-wide forecast range), or
// null when the event carries no LPGM forecast.
export function eewLgForecastLabel(v: Pick<EewValue, "lgForecast">): string | null {
  if (!v.lgForecast) return null;
  const { from, to } = v.lgForecast;
  return to !== null && to !== from ? `予想${lgClassLabel(from)}〜${to}` : `予想${lgClassLabel(from)}`;
}

// ==========================================
// 🌏 Quake advisory (coverage expansion, DESIGN #18)
// ==========================================
// 🎨 No bot embed canon exists for these kinds yet (the bot does
// not render them), so the colours are bosai-local fixed values in
// the same severity language: the 巨大地震警戒 keyword is the
// strongest state and takes the alert red, other attention states
// the warning orange, and plain commentary the telegram grey-blue.
export function quakeAdvisoryColor(v: Pick<QuakeAdvisoryValue, "category" | "keyword">): string {
  if (v.keyword === "巨大地震警戒") return "#d32f2f";
  if (v.category === "nankai-commentary") return "#607d8b";
  return "#ef6c00";
}

// 🏷️ Telegram-family names by category (hub QuakeAdvisoryCategory).
export function quakeAdvisoryCategoryLabel(category: string): string {
  switch (category) {
    case "nankai-temporary":
      return "南海トラフ地震臨時情報";
    case "nankai-commentary":
      return "南海トラフ地震関連解説情報";
    case "hokkaido-sanriku":
      return "北海道・三陸沖後発地震注意情報";
    default:
      return "地震関連情報";
  }
}

// ==========================================
// 🌦️ Weather info / 🔌 Power outage (coverage expansion)
// ==========================================
export const WEATHER_INFO_COLOR = "#1976d2";
export const POWER_OUTAGE_COLOR = "#795548";

// 🔄 Transition wording the hub attaches at distribution time.
export function powerOutageTransitionLabel(transition: string | null): string {
  switch (transition) {
    case "occurred":
      return "新規発生";
    case "grew":
      return "戸数増加";
    case "shrank":
      return "一部復旧";
    case "changed":
      return "内訳変化";
    case "recovered":
      return "復旧";
    default:
      return "";
  }
}

// 🏙️ Municipality breakdown, bounded: the largest municipalities
// first (unknown counts last), top entries + ほかN市区町村.
export const POWER_OUTAGE_MUNICIPALITY_LIMIT = 8;
export function powerOutageMunicipalityLine(v: PowerOutageValue, limit = POWER_OUTAGE_MUNICIPALITY_LIMIT): string {
  const sorted = [...v.municipalities].sort((a, b) => (b.households ?? -1) - (a.households ?? -1));
  const shown = sorted.slice(0, limit);
  const rest = sorted.length - shown.length;
  const parts = shown.map((m) => (m.householdsLabel ? `${m.name}（${m.householdsLabel}）` : m.name));
  return `停電中の市区町村: ${parts.join("、")}${rest > 0 ? ` ほか${rest}市区町村` : ""}`;
}

// ==========================================
// 📶 Telecom outage (DESIGN #19)
// ==========================================
// 🎨 No bot embed canon exists for this kind yet (the bot does
// not render it), so the colour is a bosai-local fixed value like
// the DESIGN #18 panels: a dark cyan that stays distinct from the
// power-outage brown and the weather-info blue. Severity is
// carried by the status wording, not by colour (the power-outage
// panel does the same with its single fixed colour). When a bot
// canon appears, align to it as in stages 1 and 3.
export const TELECOM_OUTAGE_COLOR = "#00838f";

// 📶 Status wording (the carriers' own phrasing, as the hub
// records it: degraded = ご利用しづらい, down = ご利用いただけない).
export function telecomOutageStatusLabel(status: TelecomOutageValue["status"]): string {
  switch (status) {
    case "down":
      return "利用不可";
    case "degraded":
      return "利用しづらい";
    case "recovered":
      return "復旧";
    default:
      return "";
  }
}

// 📍 Affected-area line, bounded like the power-outage
// municipality line (top entries + ほかNエリア). Docomo rows
// carry their per-prefecture status; other carriers' rows have
// none and render as bare names.
export const TELECOM_OUTAGE_AREA_LIMIT = 10;
export function telecomOutageAreaLine(v: TelecomOutageValue, limit = TELECOM_OUTAGE_AREA_LIMIT): string {
  const shown = v.areas.slice(0, limit);
  const rest = v.areas.length - shown.length;
  const parts = shown.map((a) => (a.status ? `${a.name}（${telecomOutageStatusLabel(a.status)}）` : a.name));
  return `影響エリア: ${parts.join("、")}${rest > 0 ? ` ほか${rest}エリア` : ""}`;
}

// ==========================================
// 📋 Generic advisory items
// ==========================================
// 📋 The uniform shape the dashboard renders for the advisory
// kinds: colour chip + title + meta + body lines. Converters in
// lib/a2s.ts produce the values; the mappers here own the wording.
export interface AdvisoryItem {
  key: string;
  color: string;
  title: string;
  meta: string;
  lines: string[];
}

// 🕐 Join the non-empty parts of a meta line.
function metaLine(parts: readonly (string | null | undefined)[]): string {
  return parts.filter((p): p is string => typeof p === "string" && p !== "").join(" ／ ");
}

// 📝 Headline + body text as body lines (the bot joins them the
// same way; the headline alone when there is no body).
function textLines(headline: string, text: string): string[] {
  const lines: string[] = [];
  if (headline) lines.push(headline);
  if (text && text !== headline) lines.push(text);
  return lines;
}

export function floodAdvisoryItem(v: FloodValue): AdvisoryItem {
  const title = v.title || `${v.river} ${v.category}`;
  const lines = textLines(v.headline, v.text);
  const stations = floodStationLines(v);
  if (stations.length > 0) {
    const rest = v.stations.length - stations.length;
    lines.push(`対象観測所の現況: ${stations.join("、")}${rest > 0 ? ` ほか${rest}観測所` : ""}`);
  }
  return {
    key: v.key,
    color: floodColor(v),
    title: v.cancelled ? `${title}（解除）` : title,
    meta: metaLine([`対象河川: ${v.rivers.join("、")}`, v.area ? `予報区域: ${v.area}` : null, v.category ? `種別: ${v.category}` : null, v.office ? `発表官署: ${v.office}` : null, issuedMeta(v.reportDatetime)]),
    lines,
  };
}

export function tornadoAdvisoryItem(v: TornadoValue): AdvisoryItem {
  return {
    key: v.key,
    color: TORNADO_COLOR,
    title: v.witnessed ? "竜巻注意情報（目撃情報あり）" : "竜巻注意情報",
    meta: metaLine([issuedMeta(v.reportDatetime), v.areas.length > 0 ? `対象地域: ${v.areas.join("、")}` : null, v.office ? `発表官署: ${v.office}` : null, v.validUntil ? `有効期限: ${v.validUntil}` : null]),
    lines: textLines(v.headline, v.text),
  };
}

export function recordRainAdvisoryItem(v: RecordRainValue): AdvisoryItem {
  const type = rainfallTypeLabel(v.rainfallType);
  const rain = v.rainfallLabel ? `雨量（1時間）: ${type ? `${v.rainfallLabel}（${type}）` : v.rainfallLabel}` : null;
  return {
    key: v.key,
    color: RECORD_RAIN_COLOR,
    title: "記録的短時間大雨情報",
    meta: metaLine([issuedMeta(v.reportDatetime), v.station ? `地点: ${v.station}` : null, rain, v.areas.length > 0 ? `対象地域: ${v.areas.join("、")}` : null]),
    lines: textLines(v.headline, v.text),
  };
}

export function linearRainAdvisoryItem(v: LinearRainValue): AdvisoryItem {
  return {
    key: v.key,
    color: LINEAR_RAIN_COLOR,
    title: v.title || "顕著な大雨に関する情報",
    meta: metaLine([issuedMeta(v.reportDatetime), v.areas.length > 0 ? `対象地域: ${v.areas.join("、")}` : null, v.office ? `発表官署: ${v.office}` : null]),
    lines: textLines(v.headline, v.text),
  };
}

export function volcanoAdvisoryItem(v: VolcanoValue): AdvisoryItem {
  const level = volcanoLevelLabel(v);
  return {
    key: v.key,
    color: volcanoColor(v),
    title: `${v.volcanoName} ${v.category}`,
    meta: metaLine([issuedMeta(v.reportDatetime), level ? `噴火警戒レベル: ${level}` : null, v.areas.length > 0 ? `対象市町村: ${v.areas.join("、")}` : null]),
    lines: textLines(v.headline, v.text),
  };
}

export function heatAdvisoryItem(v: HeatValue): AdvisoryItem {
  const targets = heatTargetLine(v);
  const wbgt = v.maxWbgt !== null ? `日最高WBGT: ${v.maxWbgtStation ? `${v.maxWbgt}（${v.maxWbgtStation}）` : `${v.maxWbgt}`}` : null;
  return {
    key: v.key,
    color: heatColor(v.level),
    title: `${v.levelName} ${v.areaName}`,
    meta: metaLine([`都道府県: ${v.prefName}`, issuedMeta(v.reportDatetime), targets ? `対象日: ${targets}` : null, wbgt]),
    lines: [],
  };
}

export function riverAdvisoryItem(v: RiverValue): AdvisoryItem {
  const lines: string[] = [];
  if (v.metric === "level") {
    const thresholds = riverThresholdLine(v);
    if (thresholds) lines.push(`基準水位: ${thresholds}`);
  }
  const current =
    v.metric === "level"
      ? v.value !== null
        ? `現在水位: ${v.value}m`
        : "現在水位: 欠測"
      : [v.value !== null ? `時間雨量: ${v.value}mm` : null, v.rain10m !== null ? `10分雨量: ${v.rain10m}mm` : null]
          .filter(Boolean)
          .join(" ／ ") || "雨量: 欠測";
  return {
    key: v.key,
    color: riverColor(v.stateSeverity),
    title: `${v.riverName} ${v.stationName}（${v.levelState}）`,
    meta: metaLine([v.systemName ? `水系: ${v.systemName}` : null, current, `観測時刻: ${v.observedAt}`]),
    lines: [...lines, "値は速報値（未精査）です。"],
  };
}

export function damAdvisoryItem(v: DamValue): AdvisoryItem {
  const num = (n: number | null, unit: string) => (n !== null ? `${n}${unit}` : "欠測");
  return {
    key: v.key,
    color: damColor(v),
    title: `${v.name}（${v.riverName}） ${v.discharging ? "放流中" : "放流停止"}`,
    meta: metaLine([
      v.systemName ? `水系: ${v.systemName}` : null,
      `貯水率: ${num(v.storageRate, "%")}`,
      `貯水位: ${num(v.storageLevel, "m")}`,
      `全流入量: ${num(v.inflow, "m³/s")}`,
      `全放流量: ${num(v.outflow, "m³/s")}`,
      `観測時刻: ${v.observedAt}`,
    ]),
    lines: ["値は速報値（未精査）です。"],
  };
}

export function quakeAdvisoryItem(v: QuakeAdvisoryValue): AdvisoryItem {
  return {
    key: v.key,
    color: quakeAdvisoryColor(v),
    title: v.title || quakeAdvisoryCategoryLabel(v.category),
    meta: metaLine([
      quakeAdvisoryCategoryLabel(v.category),
      v.keyword ? `キーワード: ${v.keyword}` : null,
      v.office ? `発表官署: ${v.office}` : null,
      issuedMeta(v.reportDatetime),
    ]),
    lines: textLines(v.headline, v.text),
  };
}

export function weatherInfoItem(v: WeatherInfoValue): AdvisoryItem {
  return {
    key: v.key,
    color: WEATHER_INFO_COLOR,
    title: v.title || "気象情報",
    meta: metaLine([
      v.category ? `分類: ${v.category}` : null,
      v.areas.length > 0 ? `対象地域: ${v.areas.join("、")}` : null,
      v.office ? `発表官署: ${v.office}` : null,
      issuedMeta(v.reportDatetime),
    ]),
    lines: textLines(v.headline, v.text),
  };
}

export function powerOutageItem(v: PowerOutageValue): AdvisoryItem {
  const transition = powerOutageTransitionLabel(v.transition);
  const total = v.totalHouseholdsLabel
    ? `停電戸数: ${v.totalHouseholdsLabel}`
    : v.totalHouseholds !== null
      ? `停電戸数: 約${v.totalHouseholds.toLocaleString("ja-JP")}戸`
      : null;
  const lines: string[] = [];
  if (v.municipalities.length > 0) lines.push(powerOutageMunicipalityLine(v));
  return {
    key: v.key,
    color: POWER_OUTAGE_COLOR,
    title: `${v.utilityName} ${v.prefName}の停電${v.status === "recovered" ? "（復旧）" : ""}`,
    meta: metaLine([total, transition ? `状況: ${transition}` : null, v.reportedAt ? `時点: ${v.reportedAt}` : null]),
    lines,
  };
}

export function telecomOutageItem(v: TelecomOutageValue): AdvisoryItem {
  const lines: string[] = [];
  if (v.detail) lines.push(v.detail);
  if (v.areas.length > 0) lines.push(telecomOutageAreaLine(v));
  return {
    key: v.key,
    color: TELECOM_OUTAGE_COLOR,
    title: `${v.carrierName}の通信障害（${telecomOutageStatusLabel(v.status)}）`,
    meta: metaLine([
      v.startedAt ? `発生時刻: ${v.startedAt}` : null,
      v.endedAt ? `復旧時刻: ${v.endedAt}` : null,
      v.reportedAt ? `掲載・更新: ${v.reportedAt}` : null,
    ]),
    lines,
  };
}

export function sedimentAdvisoryItem(v: SedimentValue): AdvisoryItem {
  return {
    key: v.key,
    color: SEDIMENT_COLOR,
    title: `土砂災害警戒情報 ${v.prefName} ${v.cityName}`,
    meta: issuedMeta(v.reportDatetime),
    lines: v.headline ? [v.headline] : [],
  };
}

// ==========================================
// 📋 Parity expansion kinds (DESIGN #20)
// ==========================================
// 🎨 No bot embed canon exists for these kinds either (the bot
// does not render them), so the colours are bosai-local fixed
// values in the same severity language as the DESIGN #18/#19
// panels: forecast takes a deeper blue of the weather family,
// outlook a dark teal, the marine pair share one sea blue (the
// record-rain / linear-rain pair already share a colour the
// same way), and the FDMA report a dark document brown distinct
// from the power-outage brown. Lightning and tide carry their
// own state ladders below instead of a single fixed colour.
export const FORECAST_COLOR = "#1565c0";
export const OUTLOOK_COLOR = "#00695c";
export const MARINE_COLOR = "#0277bd";
export const FDMA_COLOR = "#4e342e";

// 🏷️ Telegram-family names by category (hub ForecastCategory).
export function forecastCategoryLabel(category: string): string {
  switch (category) {
    case "daily":
      return "府県天気予報";
    case "overview":
      return "天気概況";
    case "weekly":
      return "週間天気予報";
    default:
      return "天気予報";
  }
}

// 🏷️ Telegram-family names by category (hub OutlookCategory).
export function outlookCategoryLabel(category: string): string {
  switch (category) {
    case "possibility":
      return "早期注意情報";
    case "early-weather":
      return "早期天候情報";
    case "seasonal":
      return "季節予報";
    case "two-week":
      return "2週間気温予報";
    default:
      return "見通し情報";
  }
}

// 🏷️ Telegram-family names by category (hub MarineWarningCategory).
export function marineWarningCategoryLabel(category: string): string {
  switch (category) {
    case "general":
      return "全般海上警報";
    case "local":
      return "地方海上警報";
    default:
      return "海上警報";
  }
}

// 🚢 Warning entries grouped by kind (document order kept), one
// line per kind with its sea areas joined — the same grouping
// the hub's generated headline uses.
export function marineWarningLines(warnings: MarineWarningEntryValue[]): string[] {
  const byName = new Map<string, string[]>();
  for (const w of warnings) {
    const areas = byName.get(w.name) ?? [];
    for (const a of w.areas) if (!areas.includes(a)) areas.push(a);
    byName.set(w.name, areas);
  }
  return [...byName.entries()].map(([name, areas]) => (areas.length > 0 ? `${name}: ${areas.join("、")}` : name));
}

export function marineWarningItem(v: MarineWarningValue): AdvisoryItem {
  return {
    key: v.key,
    color: MARINE_COLOR,
    title: v.title || "海上警報",
    meta: metaLine([
      `分類: ${marineWarningCategoryLabel(v.category)}`,
      v.office ? `発表官署: ${v.office}` : null,
      issuedMeta(v.reportDatetime),
      v.validUntil ? `有効期限: ${v.validUntil}` : null,
    ]),
    lines: [...textLines(v.headline, v.text), ...marineWarningLines(v.warnings)],
  };
}

export function marineForecastItem(v: MarineForecastValue): AdvisoryItem {
  return {
    key: v.key,
    color: MARINE_COLOR,
    title: v.title || "海上予報",
    meta: metaLine([
      v.areas.length > 0 ? `対象海域: ${v.areas.join("、")}` : null,
      v.office ? `発表官署: ${v.office}` : null,
      issuedMeta(v.reportDatetime),
      v.validUntil ? `有効期限: ${v.validUntil}` : null,
    ]),
    // 📌 The headline falls back to the title hub-side; repeating
    // it as a body line would only duplicate the panel title.
    lines: [...textLines(v.headline && v.headline !== v.title ? v.headline : "", v.text), ...marineWarningLines(v.warnings)],
  };
}

export function forecastItem(v: ForecastValue): AdvisoryItem {
  return {
    key: v.key,
    color: FORECAST_COLOR,
    title: v.title || "天気予報",
    meta: metaLine([
      `分類: ${forecastCategoryLabel(v.category)}`,
      v.areas.length > 0 ? `対象地域: ${v.areas.join("、")}` : null,
      v.office ? `発表官署: ${v.office}` : null,
      issuedMeta(v.reportDatetime),
      v.validUntil ? `有効期限: ${v.validUntil}` : null,
    ]),
    lines: textLines(v.headline && v.headline !== v.title ? v.headline : "", v.text),
  };
}

export function outlookItem(v: OutlookValue): AdvisoryItem {
  return {
    key: v.key,
    color: OUTLOOK_COLOR,
    title: v.title || "見通し情報",
    meta: metaLine([
      `分類: ${outlookCategoryLabel(v.category)}`,
      v.areas.length > 0 ? `対象地域: ${v.areas.join("、")}` : null,
      v.office ? `発表官署: ${v.office}` : null,
      issuedMeta(v.reportDatetime),
      v.validUntil ? `有効期限: ${v.validUntil}` : null,
    ]),
    lines: textLines(v.headline && v.headline !== v.title ? v.headline : "", v.text),
  };
}

// ==========================================
// ⚡ Lightning (DESIGN #20)
// ==========================================
// 🎨 The chip colours are the JMA 雷ナウキャスト legend colours
// themselves (the hub lib's tile palette: yellow / orange / red
// / purple for activity 1–4), so the panel reads the same ladder
// as the official nowcast map. The radar-tile overlay is a
// future option (DESIGN #20); the panel is per-prefecture text.
export function lightningColor(maxLevel: number): string {
  switch (maxLevel) {
    case 4:
      return "#c800ff";
    case 3:
      return "#ff2800";
    case 2:
      return "#ffaa00";
    case 1:
      return "#faf500";
    default:
      return "#757575";
  }
}

// 🏙️ Municipalities with activity, bounded like the other
// panels (top entries by activity + ほかN市区町村）.
export const LIGHTNING_MUNICIPALITY_LIMIT = 10;
export function lightningMunicipalityLine(v: LightningValue, limit = LIGHTNING_MUNICIPALITY_LIMIT): string {
  const shown = v.municipalities.slice(0, limit);
  const rest = v.municipalities.length - shown.length;
  const parts = shown.map((m) => `${m.name}（活動度${m.maxLevel}）`);
  return `活動のある市区町村: ${parts.join("、")}${rest > 0 ? ` ほか${rest}市区町村` : ""}`;
}

// 🔢 Mesh counts per activity level, in level order.
export function lightningLevelCountsLine(v: LightningValue): string {
  const parts = Object.entries(v.levelCounts)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([level, count]) => `活動度${level}: ${count}`);
  return parts.length > 0 ? `活動度別メッシュ数: ${parts.join("、")}` : "";
}

export function lightningItem(v: LightningValue): AdvisoryItem {
  const lines: string[] = [];
  if (v.municipalities.length > 0) lines.push(lightningMunicipalityLine(v));
  const counts = lightningLevelCountsLine(v);
  if (counts) lines.push(counts);
  const valid = parseJstTime(v.validTime);
  return {
    key: v.key,
    color: lightningColor(v.maxLevel),
    title: `${v.prefName} ${v.maxLevelName || `活動度${v.maxLevel}`}`,
    meta: metaLine([valid ? `解析時刻: ${fmtTime(valid)}` : null, v.meshCount > 0 ? `活動メッシュ: ${v.meshCount}` : null]),
    lines,
  };
}

// ==========================================
// 🌊 Tide (DESIGN #20)
// ==========================================
// 🎨 The standard state follows the warning ladder: level5
// （特別警報基準） purple and level4 （警報基準） red, as in the
// warning / flood canons; below-standard takes a sea blue and a
// station without standards the neutral grey.
export function tideStandardStateColor(state: string): string {
  switch (state) {
    case "above-level5":
      return "#8e24aa";
    case "above-level4":
      return "#d32f2f";
    case "below":
      return "#0288d1";
    default:
      return "#757575";
  }
}

export function tideStandardStateLabel(state: string): string {
  switch (state) {
    case "above-level5":
      return "特別警報基準超過";
    case "above-level4":
      return "警報基準超過";
    case "below":
      return "基準未満";
    default:
      return "基準なし";
  }
}

// ==========================================
// 🚒 FDMA damage reports (DESIGN #20)
// ==========================================
// 🔢 One figure cell: a blank in the source report is "―"
// (unreported) and an explicit 0 stays "0" — the distinction is
// the hub's contract and the tables must not blur it.
export function fdmaFigure(n: number | null): string {
  return n === null ? "―" : n.toLocaleString("ja-JP");
}

// 📋 The 13 standard columns, split into the human and housing
// tables the panel renders (the source PDF's own grouping).
export const FDMA_HUMAN_FIGURES: { key: keyof FdmaDamageFiguresValue; label: string }[] = [
  { key: "deaths", label: "死者" },
  { key: "deathsRelated", label: "災害関連死" },
  { key: "missing", label: "行方不明" },
  { key: "injuredSerious", label: "重傷" },
  { key: "injuredMinor", label: "軽傷" },
  { key: "injuredTotal", label: "負傷計" },
  { key: "humanTotal", label: "人的計" },
];

export const FDMA_HOUSE_FIGURES: { key: keyof FdmaDamageFiguresValue; label: string }[] = [
  { key: "housesDestroyed", label: "全壊" },
  { key: "housesHalfDestroyed", label: "半壊" },
  { key: "housesFloodAbove", label: "床上浸水" },
  { key: "housesFloodBelow", label: "床下浸水" },
  { key: "housesPartial", label: "一部破損" },
  { key: "housesTotal", label: "住家計" },
];

// 🌊 A tide station's standard levels on one line (only the
// levels the warning area defines appear).
export function tideStandardLine(v: TideValue): string {
  const parts: string[] = [];
  if (v.standardLevel4Cm !== null) parts.push(`警報基準 ${v.standardLevel4Cm}cm`);
  if (v.standardLevel5Cm !== null) parts.push(`特別警報基準 ${v.standardLevel5Cm}cm`);
  return parts.join(" / ");
}

// ==========================================
// 🛣️ Road closures (DESIGN #24)
// ==========================================
// 🎨 No bot embed canon exists for this kind yet (the bot does
// not render it), so the colour is a bosai-local fixed value like
// the DESIGN #18–#20 panels: a roadwork amber that stays distinct
// from the neighbouring infrastructure kinds (power-outage brown
// #795548, telecom dark cyan #00838f, FDMA dark brown #4e342e)
// and from the tornado deep orange (#e64a19). A lifted closure
// takes the same "finished" grey as a lifted evacuation order.
export const ROAD_CLOSURE_COLOR = "#ff8f00";
export const ROAD_CLOSURE_LIFTED_COLOR = "#78909c";

// 🏷️ Cause categories (hub RoadClosureCategory, derived hub-side
// from the source wording; the source wording itself is shown
// alongside as 原因 whenever it differs from the category name).
export function roadClosureCategoryLabel(category: string): string {
  switch (category) {
    case "accident":
      return "事故";
    case "debris":
      return "落下物";
    case "vehicle":
      return "故障車";
    case "emergency-work":
      return "緊急工事";
    case "weather-disaster":
      return "気象・災害";
    case "planned-work":
      return "計画工事";
    default:
      return "その他";
  }
}

// 🕐 "M/D HH:mm" for one closure timestamp (ISO 8601 with offset,
// as the hub issues them), the raw string when unparsable, ""
// when absent — the issuedMeta rule.
function roadClosureTimeLabel(s: string | null): string {
  if (!s) return "";
  const d = parseJstTime(s) ?? new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return fmtTime(d);
}

export function roadClosureItem(v: RoadClosureValue): AdvisoryItem {
  const lifted = v.status === "lifted";
  // 📌 The MLIT list titles embed the source list's own line
  // breaks; collapse whitespace so the panel title reads as one
  // line. The fallback rebuilds the lib's title shape.
  const title = v.title.replace(/\s+/g, " ").trim() || `${v.roadName} ${v.section} 通行止（${v.causeText}）`;
  const cause =
    v.causeText && v.causeText !== roadClosureCategoryLabel(v.category)
      ? `原因: ${v.causeText}（${roadClosureCategoryLabel(v.category)}）`
      : `原因: ${roadClosureCategoryLabel(v.category)}`;
  const started = roadClosureTimeLabel(v.startedAt);
  const liftPlanned = roadClosureTimeLabel(v.liftPlannedAt);
  const announced = roadClosureTimeLabel(v.announcedAt);
  const lines: string[] = [];
  if (v.note) lines.push(`備考: ${v.note}`);
  return {
    key: v.key,
    color: lifted ? ROAD_CLOSURE_LIFTED_COLOR : ROAD_CLOSURE_COLOR,
    title: lifted ? `${title}（解除）` : title,
    meta: metaLine([
      v.prefecture ? `都道府県: ${v.prefecture}` : null,
      `区間: ${v.section}`,
      v.direction ? `方向: ${v.direction}` : null,
      cause,
      started ? `規制開始: ${started}` : null,
      liftPlanned ? `解除予定: ${liftPlanned}` : null,
      announced ? `発表: ${announced}` : null,
      v.lengthKm !== null && v.lengthKm > 0 ? `延長: ${v.lengthKm}km` : null,
      v.winter ? "冬期通行規制" : null,
      v.administrator ? `管理: ${v.administrator}` : null,
    ]),
    lines,
  };
}
