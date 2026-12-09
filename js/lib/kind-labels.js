// ==========================================
// 🏷️ 種別ラベルと表示整形
// 各種別のタイトル、メタ行、本文行など、パネル表示の文言を作る。
// ==========================================

import { fmtTime, parseJstTime } from "./core.js";
function issuedMeta(reportDatetime) {
  if (!reportDatetime) return "";
  const d = parseJstTime(reportDatetime) ?? new Date(reportDatetime);
  if (Number.isNaN(d.getTime())) return `\u767A\u8868\u65E5\u6642: ${reportDatetime}`;
  return `\u767A\u8868\u65E5\u6642: ${fmtTime(d)}`;
}
const KIND_LABELS = {
  quake: "\u5730\u9707\u60C5\u5831",
  eew: "\u7DCA\u6025\u5730\u9707\u901F\u5831",
  tsunami: "\u6D25\u6CE2\u60C5\u5831",
  warning: "\u6C17\u8C61\u8B66\u5831\u30FB\u6CE8\u610F\u5831",
  typhoon: "\u53F0\u98A8\u60C5\u5831",
  flood: "\u6307\u5B9A\u6CB3\u5DDD\u6D2A\u6C34\u4E88\u5831",
  sediment: "\u571F\u7802\u707D\u5BB3\u8B66\u6212\u60C5\u5831",
  tornado: "\u7ADC\u5DFB\u6CE8\u610F\u60C5\u5831",
  "record-rain": "\u8A18\u9332\u7684\u77ED\u6642\u9593\u5927\u96E8\u60C5\u5831",
  "linear-rain": "\u9855\u8457\u306A\u5927\u96E8\u306B\u95A2\u3059\u308B\u60C5\u5831",
  volcano: "\u706B\u5C71\u60C5\u5831",
  river: "\u6CB3\u5DDD\u60C5\u5831",
  dam: "\u30C0\u30E0\u60C5\u5831",
  heat: "\u71B1\u4E2D\u75C7\u8B66\u6212\u30A2\u30E9\u30FC\u30C8",
  evacuation: "\u907F\u96E3\u60C5\u5831",
  "quake-advisory": "\u5730\u9707\u95A2\u9023\u306E\u81E8\u6642\u30FB\u89E3\u8AAC\u60C5\u5831",
  "weather-info": "\u6C17\u8C61\u60C5\u5831",
  "power-outage": "\u505C\u96FB\u60C5\u5831",
  "telecom-outage": "\u901A\u4FE1\u969C\u5BB3\u60C5\u5831",
  tide: "\u6F6E\u4F4D\u89B3\u6E2C\u60C5\u5831",
  lightning: "\u96F7\u6D3B\u52D5\u5EA6",
  "fdma-report": "\u707D\u5BB3\u88AB\u5BB3\u5831",
  "marine-warning": "\u6D77\u4E0A\u8B66\u5831",
  "marine-forecast": "\u6D77\u4E0A\u4E88\u5831",
  forecast: "\u5929\u6C17\u4E88\u5831",
  outlook: "\u898B\u901A\u3057\u60C5\u5831",
  "road-closure": "\u9053\u8DEF\u898F\u5236\u60C5\u5831",
};
function evacuationLevelLabel(level) {
  switch (level) {
    case 3:
      return "\u30EC\u30D9\u30EB3 \u9AD8\u9F62\u8005\u7B49\u907F\u96E3";
    case 4:
      return "\u30EC\u30D9\u30EB4 \u907F\u96E3\u6307\u793A";
    case 5:
      return "\u30EC\u30D9\u30EB5 \u7DCA\u6025\u5B89\u5168\u78BA\u4FDD";
    default:
      return `\u30EC\u30D9\u30EB${level}`;
  }
}
function evacuationColor(v) {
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
function evacuationTitle(v) {
  const place = `${v.prefName}${v.cityName}`;
  return v.status === "lifted" ? `\u907F\u96E3\u60C5\u5831 \u89E3\u9664 ${place}` : `\u907F\u96E3\u60C5\u5831 ${place}`;
}
function evacuationSourceLabel(v) {
  return v.official ? `${v.prefName}\u9632\u707D\u30DD\u30FC\u30BF\u30EB` : "Yahoo!\u5929\u6C17\u30FB\u707D\u5BB3";
}
const EVACUATION_DISTRICT_LIMIT = 10;
function evacuationDistrictLines(v, limit = EVACUATION_DISTRICT_LIMIT) {
  return v.districts.slice(0, limit).map((d) => (d.category ? `${d.name}\uFF08${d.category}\uFF09` : d.name));
}
function floodColor(v) {
  if (v.cancelled || v.severity <= 0) return "#43a047";
  if (v.severity >= 5) return "#8e24aa";
  if (v.severity === 4) return "#d32f2f";
  if (v.severity === 3) return "#ef6c00";
  return "#f9a825";
}
function floodStationLines(v, limit = 8) {
  return v.stations.slice(0, limit).map((s) => {
    const parts = [s.name];
    if (s.waterLevel) parts.push(`\u6C34\u4F4D ${s.waterLevel}m`);
    if (s.condition) parts.push(s.condition);
    return parts.join(" / ");
  });
}
const SEDIMENT_COLOR = "#d32f2f";
const TORNADO_COLOR = "#e64a19";
const RECORD_RAIN_COLOR = "#5e35b1";
const LINEAR_RAIN_COLOR = "#5e35b1";
function rainfallTypeLabel(type) {
  if (type === "observed") return "\u89B3\u6E2C";
  if (type === "analysis") return "\u89E3\u6790\u96E8\u91CF";
  return "";
}
function volcanoColor(v) {
  if (v.category === "\u5674\u706B\u901F\u5831") return "#d32f2f";
  if (v.level !== null && v.level >= 4) return "#d32f2f";
  if (v.level !== null && v.level >= 3) return "#ef6c00";
  if (v.category === "\u5674\u706B\u8B66\u5831\u30FB\u4E88\u5831") return "#ef6c00";
  return "#607d8b";
}
function volcanoLevelLabel(v) {
  if (v.level === null) return "";
  return v.levelName ? `\u30EC\u30D9\u30EB${v.level}\uFF08${v.levelName}\uFF09` : `\u30EC\u30D9\u30EB${v.level}`;
}
function riverColor(stateSeverity) {
  if (stateSeverity >= 5) return "#8e24aa";
  if (stateSeverity === 4) return "#d32f2f";
  if (stateSeverity === 3) return "#e64a19";
  if (stateSeverity === 2) return "#ef6c00";
  if (stateSeverity === 1) return "#f9a825";
  if (stateSeverity < 0) return "#757575";
  return "#42a5f5";
}
function riverThresholdLine(v) {
  const t = v.thresholds;
  const parts = [];
  if (t.standby !== null) parts.push(`\u6C34\u9632\u56E3\u5F85\u6A5F ${t.standby}m`);
  if (t.caution !== null) parts.push(`\u6C3E\u6FEB\u6CE8\u610F ${t.caution}m`);
  if (t.refuge !== null) parts.push(`\u907F\u96E3\u5224\u65AD ${t.refuge}m`);
  if (t.danger !== null) parts.push(`\u6C3E\u6FEB\u5371\u967A ${t.danger}m`);
  if (t.flood !== null) parts.push(`\u6C3E\u6FEB\u767A\u751F ${t.flood}m`);
  return parts.join(" / ");
}
function damColor(v) {
  return v.discharging ? "#ef6c00" : "#42a5f5";
}
function heatColor(level) {
  if (level >= 3) return "#8e24aa";
  if (level === 2) return "#d32f2f";
  if (level === 1) return "#ef6c00";
  return "#757575";
}
function heatTargetLine(v) {
  const parts = [];
  if (v.target1.flag >= 1) parts.push(`\u5F53\u65E5\uFF08${v.target1.date}\uFF09`);
  if (v.target2.flag >= 1) parts.push(`\u7FCC\u65E5\uFF08${v.target2.date}\uFF09`);
  return parts.join(" / ");
}
function lgClassLabel(lgInt) {
  return `\u9577\u5468\u671F\u5730\u9707\u52D5\u968E\u7D1A${lgInt}`;
}
const QUAKE_LG_AREA_LIMIT = 5;
function quakeLgSummary(lg, limit = QUAKE_LG_AREA_LIMIT) {
  const areas = [...lg.areas].sort((a, b) => b.maxLgInt - a.maxLgInt);
  const shown = areas.slice(0, limit);
  const rest = areas.length - shown.length;
  const areaText = shown.map((a) => `${a.name} \u968E\u7D1A${a.maxLgInt}`).join("\u3001");
  return `\u9577\u5468\u671F\u5730\u9707\u52D5: \u6700\u5927${lgClassLabel(lg.maxLgInt)}${areaText ? `\uFF08${areaText}${rest > 0 ? ` \u307B\u304B${rest}\u533A\u57DF` : ""}\uFF09` : ""}`;
}
function eewLgForecastLabel(v) {
  if (!v.lgForecast) return null;
  const { from, to } = v.lgForecast;
  return to !== null && to !== from
    ? `\u4E88\u60F3${lgClassLabel(from)}\u301C${to}`
    : `\u4E88\u60F3${lgClassLabel(from)}`;
}
function quakeAdvisoryColor(v) {
  if (v.keyword === "\u5DE8\u5927\u5730\u9707\u8B66\u6212") return "#d32f2f";
  if (v.category === "nankai-commentary") return "#607d8b";
  return "#ef6c00";
}
function quakeAdvisoryCategoryLabel(category) {
  switch (category) {
    case "nankai-temporary":
      return "\u5357\u6D77\u30C8\u30E9\u30D5\u5730\u9707\u81E8\u6642\u60C5\u5831";
    case "nankai-commentary":
      return "\u5357\u6D77\u30C8\u30E9\u30D5\u5730\u9707\u95A2\u9023\u89E3\u8AAC\u60C5\u5831";
    case "hokkaido-sanriku":
      return "\u5317\u6D77\u9053\u30FB\u4E09\u9678\u6C96\u5F8C\u767A\u5730\u9707\u6CE8\u610F\u60C5\u5831";
    default:
      return "\u5730\u9707\u95A2\u9023\u60C5\u5831";
  }
}
const WEATHER_INFO_COLOR = "#1976d2";
const POWER_OUTAGE_COLOR = "#795548";
function powerOutageTransitionLabel(transition) {
  switch (transition) {
    case "occurred":
      return "\u65B0\u898F\u767A\u751F";
    case "grew":
      return "\u6238\u6570\u5897\u52A0";
    case "shrank":
      return "\u4E00\u90E8\u5FA9\u65E7";
    case "changed":
      return "\u5185\u8A33\u5909\u5316";
    case "recovered":
      return "\u5FA9\u65E7";
    default:
      return "";
  }
}
const POWER_OUTAGE_MUNICIPALITY_LIMIT = 8;
function powerOutageMunicipalityLine(v, limit = POWER_OUTAGE_MUNICIPALITY_LIMIT) {
  const sorted = [...v.municipalities].sort((a, b) => (b.households ?? -1) - (a.households ?? -1));
  const shown = sorted.slice(0, limit);
  const rest = sorted.length - shown.length;
  const parts = shown.map((m) => (m.householdsLabel ? `${m.name}\uFF08${m.householdsLabel}\uFF09` : m.name));
  return `\u505C\u96FB\u4E2D\u306E\u5E02\u533A\u753A\u6751: ${parts.join("\u3001")}${rest > 0 ? ` \u307B\u304B${rest}\u5E02\u533A\u753A\u6751` : ""}`;
}
const TELECOM_OUTAGE_COLOR = "#00838f";
function telecomOutageStatusLabel(status) {
  switch (status) {
    case "down":
      return "\u5229\u7528\u4E0D\u53EF";
    case "degraded":
      return "\u5229\u7528\u3057\u3065\u3089\u3044";
    case "recovered":
      return "\u5FA9\u65E7";
    default:
      return "";
  }
}
const TELECOM_OUTAGE_AREA_LIMIT = 10;
function telecomOutageAreaLine(v, limit = TELECOM_OUTAGE_AREA_LIMIT) {
  const shown = v.areas.slice(0, limit);
  const rest = v.areas.length - shown.length;
  const parts = shown.map((a) => (a.status ? `${a.name}\uFF08${telecomOutageStatusLabel(a.status)}\uFF09` : a.name));
  return `\u5F71\u97FF\u30A8\u30EA\u30A2: ${parts.join("\u3001")}${rest > 0 ? ` \u307B\u304B${rest}\u30A8\u30EA\u30A2` : ""}`;
}
function metaLine(parts) {
  return parts.filter((p) => typeof p === "string" && p !== "").join(" \uFF0F ");
}
function textLines(headline, text) {
  const lines = [];
  if (headline) lines.push(headline);
  if (text && text !== headline) lines.push(text);
  return lines;
}
function floodAdvisoryItem(v) {
  const title = v.title || `${v.river} ${v.category}`;
  const lines = textLines(v.headline, v.text);
  const stations = floodStationLines(v);
  if (stations.length > 0) {
    const rest = v.stations.length - stations.length;
    lines.push(
      `\u5BFE\u8C61\u89B3\u6E2C\u6240\u306E\u73FE\u6CC1: ${stations.join("\u3001")}${rest > 0 ? ` \u307B\u304B${rest}\u89B3\u6E2C\u6240` : ""}`,
    );
  }
  return {
    key: v.key,
    color: floodColor(v),
    title: v.cancelled ? `${title}\uFF08\u89E3\u9664\uFF09` : title,
    meta: metaLine([
      `\u5BFE\u8C61\u6CB3\u5DDD: ${v.rivers.join("\u3001")}`,
      v.area ? `\u4E88\u5831\u533A\u57DF: ${v.area}` : null,
      v.category ? `\u7A2E\u5225: ${v.category}` : null,
      v.office ? `\u767A\u8868\u5B98\u7F72: ${v.office}` : null,
      issuedMeta(v.reportDatetime),
    ]),
    lines,
  };
}
function tornadoAdvisoryItem(v) {
  return {
    key: v.key,
    color: TORNADO_COLOR,
    title: v.witnessed
      ? "\u7ADC\u5DFB\u6CE8\u610F\u60C5\u5831\uFF08\u76EE\u6483\u60C5\u5831\u3042\u308A\uFF09"
      : "\u7ADC\u5DFB\u6CE8\u610F\u60C5\u5831",
    meta: metaLine([
      issuedMeta(v.reportDatetime),
      v.areas.length > 0 ? `\u5BFE\u8C61\u5730\u57DF: ${v.areas.join("\u3001")}` : null,
      v.office ? `\u767A\u8868\u5B98\u7F72: ${v.office}` : null,
      v.validUntil ? `\u6709\u52B9\u671F\u9650: ${v.validUntil}` : null,
    ]),
    lines: textLines(v.headline, v.text),
  };
}
function recordRainAdvisoryItem(v) {
  const type = rainfallTypeLabel(v.rainfallType);
  const rain = v.rainfallLabel
    ? `\u96E8\u91CF\uFF081\u6642\u9593\uFF09: ${type ? `${v.rainfallLabel}\uFF08${type}\uFF09` : v.rainfallLabel}`
    : null;
  return {
    key: v.key,
    color: RECORD_RAIN_COLOR,
    title: "\u8A18\u9332\u7684\u77ED\u6642\u9593\u5927\u96E8\u60C5\u5831",
    meta: metaLine([
      issuedMeta(v.reportDatetime),
      v.station ? `\u5730\u70B9: ${v.station}` : null,
      rain,
      v.areas.length > 0 ? `\u5BFE\u8C61\u5730\u57DF: ${v.areas.join("\u3001")}` : null,
    ]),
    lines: textLines(v.headline, v.text),
  };
}
function linearRainAdvisoryItem(v) {
  return {
    key: v.key,
    color: LINEAR_RAIN_COLOR,
    title: v.title || "\u9855\u8457\u306A\u5927\u96E8\u306B\u95A2\u3059\u308B\u60C5\u5831",
    meta: metaLine([
      issuedMeta(v.reportDatetime),
      v.areas.length > 0 ? `\u5BFE\u8C61\u5730\u57DF: ${v.areas.join("\u3001")}` : null,
      v.office ? `\u767A\u8868\u5B98\u7F72: ${v.office}` : null,
    ]),
    lines: textLines(v.headline, v.text),
  };
}
function volcanoAdvisoryItem(v) {
  const level = volcanoLevelLabel(v);
  return {
    key: v.key,
    color: volcanoColor(v),
    title: `${v.volcanoName} ${v.category}`,
    meta: metaLine([
      issuedMeta(v.reportDatetime),
      level ? `\u5674\u706B\u8B66\u6212\u30EC\u30D9\u30EB: ${level}` : null,
      v.areas.length > 0 ? `\u5BFE\u8C61\u5E02\u753A\u6751: ${v.areas.join("\u3001")}` : null,
    ]),
    lines: textLines(v.headline, v.text),
  };
}
function heatAdvisoryItem(v) {
  const targets = heatTargetLine(v);
  const wbgt =
    v.maxWbgt !== null
      ? `\u65E5\u6700\u9AD8WBGT: ${v.maxWbgtStation ? `${v.maxWbgt}\uFF08${v.maxWbgtStation}\uFF09` : `${v.maxWbgt}`}`
      : null;
  return {
    key: v.key,
    color: heatColor(v.level),
    title: `${v.levelName} ${v.areaName}`,
    meta: metaLine([
      `\u90FD\u9053\u5E9C\u770C: ${v.prefName}`,
      issuedMeta(v.reportDatetime),
      targets ? `\u5BFE\u8C61\u65E5: ${targets}` : null,
      wbgt,
    ]),
    lines: [],
  };
}
function riverAdvisoryItem(v) {
  const lines = [];
  if (v.metric === "level") {
    const thresholds = riverThresholdLine(v);
    if (thresholds) lines.push(`\u57FA\u6E96\u6C34\u4F4D: ${thresholds}`);
  }
  const current =
    v.metric === "level"
      ? v.value !== null
        ? `\u73FE\u5728\u6C34\u4F4D: ${v.value}m`
        : "\u73FE\u5728\u6C34\u4F4D: \u6B20\u6E2C"
      : [
          v.value !== null ? `\u6642\u9593\u96E8\u91CF: ${v.value}mm` : null,
          v.rain10m !== null ? `10\u5206\u96E8\u91CF: ${v.rain10m}mm` : null,
        ]
          .filter(Boolean)
          .join(" \uFF0F ") || "\u96E8\u91CF: \u6B20\u6E2C";
  return {
    key: v.key,
    color: riverColor(v.stateSeverity),
    title: `${v.riverName} ${v.stationName}\uFF08${v.levelState}\uFF09`,
    meta: metaLine([
      v.systemName ? `\u6C34\u7CFB: ${v.systemName}` : null,
      current,
      `\u89B3\u6E2C\u6642\u523B: ${v.observedAt}`,
    ]),
    lines: [...lines, "\u5024\u306F\u901F\u5831\u5024\uFF08\u672A\u7CBE\u67FB\uFF09\u3067\u3059\u3002"],
  };
}
function damAdvisoryItem(v) {
  const num = (n, unit) => (n !== null ? `${n}${unit}` : "\u6B20\u6E2C");
  return {
    key: v.key,
    color: damColor(v),
    title: `${v.name}\uFF08${v.riverName}\uFF09 ${v.discharging ? "\u653E\u6D41\u4E2D" : "\u653E\u6D41\u505C\u6B62"}`,
    meta: metaLine([
      v.systemName ? `\u6C34\u7CFB: ${v.systemName}` : null,
      `\u8CAF\u6C34\u7387: ${num(v.storageRate, "%")}`,
      `\u8CAF\u6C34\u4F4D: ${num(v.storageLevel, "m")}`,
      `\u5168\u6D41\u5165\u91CF: ${num(v.inflow, "m\xB3/s")}`,
      `\u5168\u653E\u6D41\u91CF: ${num(v.outflow, "m\xB3/s")}`,
      `\u89B3\u6E2C\u6642\u523B: ${v.observedAt}`,
    ]),
    lines: ["\u5024\u306F\u901F\u5831\u5024\uFF08\u672A\u7CBE\u67FB\uFF09\u3067\u3059\u3002"],
  };
}
function quakeAdvisoryItem(v) {
  return {
    key: v.key,
    color: quakeAdvisoryColor(v),
    title: v.title || quakeAdvisoryCategoryLabel(v.category),
    meta: metaLine([
      quakeAdvisoryCategoryLabel(v.category),
      v.keyword ? `\u30AD\u30FC\u30EF\u30FC\u30C9: ${v.keyword}` : null,
      v.office ? `\u767A\u8868\u5B98\u7F72: ${v.office}` : null,
      issuedMeta(v.reportDatetime),
    ]),
    lines: textLines(v.headline, v.text),
  };
}
function weatherInfoItem(v) {
  return {
    key: v.key,
    color: WEATHER_INFO_COLOR,
    title: v.title || "\u6C17\u8C61\u60C5\u5831",
    meta: metaLine([
      v.category ? `\u5206\u985E: ${v.category}` : null,
      v.areas.length > 0 ? `\u5BFE\u8C61\u5730\u57DF: ${v.areas.join("\u3001")}` : null,
      v.office ? `\u767A\u8868\u5B98\u7F72: ${v.office}` : null,
      issuedMeta(v.reportDatetime),
    ]),
    lines: textLines(v.headline, v.text),
  };
}
function powerOutageItem(v) {
  const transition = powerOutageTransitionLabel(v.transition);
  const total = v.totalHouseholdsLabel
    ? `\u505C\u96FB\u6238\u6570: ${v.totalHouseholdsLabel}`
    : v.totalHouseholds !== null
      ? `\u505C\u96FB\u6238\u6570: \u7D04${v.totalHouseholds.toLocaleString("ja-JP")}\u6238`
      : null;
  const lines = [];
  if (v.municipalities.length > 0) lines.push(powerOutageMunicipalityLine(v));
  return {
    key: v.key,
    color: POWER_OUTAGE_COLOR,
    title: `${v.utilityName} ${v.prefName}\u306E\u505C\u96FB${v.status === "recovered" ? "\uFF08\u5FA9\u65E7\uFF09" : ""}`,
    meta: metaLine([
      total,
      transition ? `\u72B6\u6CC1: ${transition}` : null,
      v.reportedAt ? `\u6642\u70B9: ${v.reportedAt}` : null,
    ]),
    lines,
  };
}
function telecomOutageItem(v) {
  const lines = [];
  if (v.detail) lines.push(v.detail);
  if (v.areas.length > 0) lines.push(telecomOutageAreaLine(v));
  return {
    key: v.key,
    color: TELECOM_OUTAGE_COLOR,
    title: `${v.carrierName}\u306E\u901A\u4FE1\u969C\u5BB3\uFF08${telecomOutageStatusLabel(v.status)}\uFF09`,
    meta: metaLine([
      v.startedAt ? `\u767A\u751F\u6642\u523B: ${v.startedAt}` : null,
      v.endedAt ? `\u5FA9\u65E7\u6642\u523B: ${v.endedAt}` : null,
      v.reportedAt ? `\u63B2\u8F09\u30FB\u66F4\u65B0: ${v.reportedAt}` : null,
    ]),
    lines,
  };
}
function sedimentAdvisoryItem(v) {
  return {
    key: v.key,
    color: SEDIMENT_COLOR,
    title: `\u571F\u7802\u707D\u5BB3\u8B66\u6212\u60C5\u5831 ${v.prefName} ${v.cityName}`,
    meta: issuedMeta(v.reportDatetime),
    lines: v.headline ? [v.headline] : [],
  };
}
const FORECAST_COLOR = "#1565c0";
const OUTLOOK_COLOR = "#00695c";
const MARINE_COLOR = "#0277bd";
const FDMA_COLOR = "#4e342e";
function forecastCategoryLabel(category) {
  switch (category) {
    case "daily":
      return "\u5E9C\u770C\u5929\u6C17\u4E88\u5831";
    case "overview":
      return "\u5929\u6C17\u6982\u6CC1";
    case "weekly":
      return "\u9031\u9593\u5929\u6C17\u4E88\u5831";
    default:
      return "\u5929\u6C17\u4E88\u5831";
  }
}
function outlookCategoryLabel(category) {
  switch (category) {
    case "possibility":
      return "\u65E9\u671F\u6CE8\u610F\u60C5\u5831";
    case "early-weather":
      return "\u65E9\u671F\u5929\u5019\u60C5\u5831";
    case "seasonal":
      return "\u5B63\u7BC0\u4E88\u5831";
    case "two-week":
      return "2\u9031\u9593\u6C17\u6E29\u4E88\u5831";
    default:
      return "\u898B\u901A\u3057\u60C5\u5831";
  }
}
function marineWarningCategoryLabel(category) {
  switch (category) {
    case "general":
      return "\u5168\u822C\u6D77\u4E0A\u8B66\u5831";
    case "local":
      return "\u5730\u65B9\u6D77\u4E0A\u8B66\u5831";
    default:
      return "\u6D77\u4E0A\u8B66\u5831";
  }
}
function marineWarningLines(warnings) {
  const byName = /* @__PURE__ */ new Map();
  for (const w of warnings) {
    const areas = byName.get(w.name) ?? [];
    for (const a of w.areas) if (!areas.includes(a)) areas.push(a);
    byName.set(w.name, areas);
  }
  return [...byName.entries()].map(([name, areas]) => (areas.length > 0 ? `${name}: ${areas.join("\u3001")}` : name));
}
function marineWarningItem(v) {
  return {
    key: v.key,
    color: MARINE_COLOR,
    title: v.title || "\u6D77\u4E0A\u8B66\u5831",
    meta: metaLine([
      `\u5206\u985E: ${marineWarningCategoryLabel(v.category)}`,
      v.office ? `\u767A\u8868\u5B98\u7F72: ${v.office}` : null,
      issuedMeta(v.reportDatetime),
      v.validUntil ? `\u6709\u52B9\u671F\u9650: ${v.validUntil}` : null,
    ]),
    lines: [...textLines(v.headline, v.text), ...marineWarningLines(v.warnings)],
  };
}
function marineForecastItem(v) {
  return {
    key: v.key,
    color: MARINE_COLOR,
    title: v.title || "\u6D77\u4E0A\u4E88\u5831",
    meta: metaLine([
      v.areas.length > 0 ? `\u5BFE\u8C61\u6D77\u57DF: ${v.areas.join("\u3001")}` : null,
      v.office ? `\u767A\u8868\u5B98\u7F72: ${v.office}` : null,
      issuedMeta(v.reportDatetime),
      v.validUntil ? `\u6709\u52B9\u671F\u9650: ${v.validUntil}` : null,
    ]),
    // 📌 見出しはハブ側でタイトルへフォールバックする。それを本文行
    // として繰り返すと、パネルのタイトルと重複するだけになる
    lines: [
      ...textLines(v.headline && v.headline !== v.title ? v.headline : "", v.text),
      ...marineWarningLines(v.warnings),
    ],
  };
}
function forecastItem(v) {
  return {
    key: v.key,
    color: FORECAST_COLOR,
    title: v.title || "\u5929\u6C17\u4E88\u5831",
    meta: metaLine([
      `\u5206\u985E: ${forecastCategoryLabel(v.category)}`,
      v.areas.length > 0 ? `\u5BFE\u8C61\u5730\u57DF: ${v.areas.join("\u3001")}` : null,
      v.office ? `\u767A\u8868\u5B98\u7F72: ${v.office}` : null,
      issuedMeta(v.reportDatetime),
      v.validUntil ? `\u6709\u52B9\u671F\u9650: ${v.validUntil}` : null,
    ]),
    lines: textLines(v.headline && v.headline !== v.title ? v.headline : "", v.text),
  };
}
function outlookItem(v) {
  return {
    key: v.key,
    color: OUTLOOK_COLOR,
    title: v.title || "\u898B\u901A\u3057\u60C5\u5831",
    meta: metaLine([
      `\u5206\u985E: ${outlookCategoryLabel(v.category)}`,
      v.areas.length > 0 ? `\u5BFE\u8C61\u5730\u57DF: ${v.areas.join("\u3001")}` : null,
      v.office ? `\u767A\u8868\u5B98\u7F72: ${v.office}` : null,
      issuedMeta(v.reportDatetime),
      v.validUntil ? `\u6709\u52B9\u671F\u9650: ${v.validUntil}` : null,
    ]),
    lines: textLines(v.headline && v.headline !== v.title ? v.headline : "", v.text),
  };
}
function lightningColor(maxLevel) {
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
const LIGHTNING_MUNICIPALITY_LIMIT = 10;
function lightningMunicipalityLine(v, limit = LIGHTNING_MUNICIPALITY_LIMIT) {
  const shown = v.municipalities.slice(0, limit);
  const rest = v.municipalities.length - shown.length;
  const parts = shown.map((m) => `${m.name}\uFF08\u6D3B\u52D5\u5EA6${m.maxLevel}\uFF09`);
  return `\u6D3B\u52D5\u306E\u3042\u308B\u5E02\u533A\u753A\u6751: ${parts.join("\u3001")}${rest > 0 ? ` \u307B\u304B${rest}\u5E02\u533A\u753A\u6751` : ""}`;
}
function lightningLevelCountsLine(v) {
  const parts = Object.entries(v.levelCounts)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([level, count]) => `\u6D3B\u52D5\u5EA6${level}: ${count}`);
  return parts.length > 0 ? `\u6D3B\u52D5\u5EA6\u5225\u30E1\u30C3\u30B7\u30E5\u6570: ${parts.join("\u3001")}` : "";
}
function lightningItem(v) {
  const lines = [];
  if (v.municipalities.length > 0) lines.push(lightningMunicipalityLine(v));
  const counts = lightningLevelCountsLine(v);
  if (counts) lines.push(counts);
  const valid = parseJstTime(v.validTime);
  return {
    key: v.key,
    color: lightningColor(v.maxLevel),
    title: `${v.prefName} ${v.maxLevelName || `\u6D3B\u52D5\u5EA6${v.maxLevel}`}`,
    meta: metaLine([
      valid ? `\u89E3\u6790\u6642\u523B: ${fmtTime(valid)}` : null,
      v.meshCount > 0 ? `\u6D3B\u52D5\u30E1\u30C3\u30B7\u30E5: ${v.meshCount}` : null,
    ]),
    lines,
  };
}
function tideStandardStateColor(state) {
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
function tideStandardStateLabel(state) {
  switch (state) {
    case "above-level5":
      return "\u7279\u5225\u8B66\u5831\u57FA\u6E96\u8D85\u904E";
    case "above-level4":
      return "\u8B66\u5831\u57FA\u6E96\u8D85\u904E";
    case "below":
      return "\u57FA\u6E96\u672A\u6E80";
    default:
      return "\u57FA\u6E96\u306A\u3057";
  }
}
function fdmaFigure(n) {
  return n === null ? "\u2015" : n.toLocaleString("ja-JP");
}
const FDMA_HUMAN_FIGURES = [
  { key: "deaths", label: "\u6B7B\u8005" },
  { key: "deathsRelated", label: "\u707D\u5BB3\u95A2\u9023\u6B7B" },
  { key: "missing", label: "\u884C\u65B9\u4E0D\u660E" },
  { key: "injuredSerious", label: "\u91CD\u50B7" },
  { key: "injuredMinor", label: "\u8EFD\u50B7" },
  { key: "injuredTotal", label: "\u8CA0\u50B7\u8A08" },
  { key: "humanTotal", label: "\u4EBA\u7684\u8A08" },
];
const FDMA_HOUSE_FIGURES = [
  { key: "housesDestroyed", label: "\u5168\u58CA" },
  { key: "housesHalfDestroyed", label: "\u534A\u58CA" },
  { key: "housesFloodAbove", label: "\u5E8A\u4E0A\u6D78\u6C34" },
  { key: "housesFloodBelow", label: "\u5E8A\u4E0B\u6D78\u6C34" },
  { key: "housesPartial", label: "\u4E00\u90E8\u7834\u640D" },
  { key: "housesTotal", label: "\u4F4F\u5BB6\u8A08" },
];
function tideStandardLine(v) {
  const parts = [];
  if (v.standardLevel4Cm !== null) parts.push(`\u8B66\u5831\u57FA\u6E96 ${v.standardLevel4Cm}cm`);
  if (v.standardLevel5Cm !== null) parts.push(`\u7279\u5225\u8B66\u5831\u57FA\u6E96 ${v.standardLevel5Cm}cm`);
  return parts.join(" / ");
}
const ROAD_CLOSURE_COLOR = "#ff8f00";
const ROAD_CLOSURE_LIFTED_COLOR = "#78909c";
function roadClosureCategoryLabel(category) {
  switch (category) {
    case "accident":
      return "\u4E8B\u6545";
    case "debris":
      return "\u843D\u4E0B\u7269";
    case "vehicle":
      return "\u6545\u969C\u8ECA";
    case "emergency-work":
      return "\u7DCA\u6025\u5DE5\u4E8B";
    case "weather-disaster":
      return "\u6C17\u8C61\u30FB\u707D\u5BB3";
    case "planned-work":
      return "\u8A08\u753B\u5DE5\u4E8B";
    default:
      return "\u305D\u306E\u4ED6";
  }
}
function roadClosureTimeLabel(s) {
  if (!s) return "";
  const d = parseJstTime(s) ?? new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return fmtTime(d);
}
function roadClosureItem(v) {
  const lifted = v.status === "lifted";
  const title =
    v.title.replace(/\s+/g, " ").trim() || `${v.roadName} ${v.section} \u901A\u884C\u6B62\uFF08${v.causeText}\uFF09`;
  const cause =
    v.causeText && v.causeText !== roadClosureCategoryLabel(v.category)
      ? `\u539F\u56E0: ${v.causeText}\uFF08${roadClosureCategoryLabel(v.category)}\uFF09`
      : `\u539F\u56E0: ${roadClosureCategoryLabel(v.category)}`;
  const started = roadClosureTimeLabel(v.startedAt);
  const liftPlanned = roadClosureTimeLabel(v.liftPlannedAt);
  const announced = roadClosureTimeLabel(v.announcedAt);
  const lines = [];
  if (v.note) lines.push(`\u5099\u8003: ${v.note}`);
  return {
    key: v.key,
    color: lifted ? ROAD_CLOSURE_LIFTED_COLOR : ROAD_CLOSURE_COLOR,
    title: lifted ? `${title}\uFF08\u89E3\u9664\uFF09` : title,
    meta: metaLine([
      v.prefecture ? `\u90FD\u9053\u5E9C\u770C: ${v.prefecture}` : null,
      `\u533A\u9593: ${v.section}`,
      v.direction ? `\u65B9\u5411: ${v.direction}` : null,
      cause,
      started ? `\u898F\u5236\u958B\u59CB: ${started}` : null,
      liftPlanned ? `\u89E3\u9664\u4E88\u5B9A: ${liftPlanned}` : null,
      announced ? `\u767A\u8868: ${announced}` : null,
      v.lengthKm !== null && v.lengthKm > 0 ? `\u5EF6\u9577: ${v.lengthKm}km` : null,
      v.winter ? "\u51AC\u671F\u901A\u884C\u898F\u5236" : null,
      v.administrator ? `\u7BA1\u7406: ${v.administrator}` : null,
    ]),
    lines,
  };
}
export {
  EVACUATION_DISTRICT_LIMIT,
  FDMA_COLOR,
  FDMA_HOUSE_FIGURES,
  FDMA_HUMAN_FIGURES,
  FORECAST_COLOR,
  KIND_LABELS,
  LIGHTNING_MUNICIPALITY_LIMIT,
  LINEAR_RAIN_COLOR,
  MARINE_COLOR,
  OUTLOOK_COLOR,
  POWER_OUTAGE_COLOR,
  POWER_OUTAGE_MUNICIPALITY_LIMIT,
  QUAKE_LG_AREA_LIMIT,
  RECORD_RAIN_COLOR,
  ROAD_CLOSURE_COLOR,
  ROAD_CLOSURE_LIFTED_COLOR,
  SEDIMENT_COLOR,
  TELECOM_OUTAGE_AREA_LIMIT,
  TELECOM_OUTAGE_COLOR,
  TORNADO_COLOR,
  WEATHER_INFO_COLOR,
  damAdvisoryItem,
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
  floodStationLines,
  forecastCategoryLabel,
  forecastItem,
  heatAdvisoryItem,
  heatColor,
  heatTargetLine,
  issuedMeta,
  lgClassLabel,
  lightningColor,
  lightningItem,
  lightningLevelCountsLine,
  lightningMunicipalityLine,
  linearRainAdvisoryItem,
  marineForecastItem,
  marineWarningCategoryLabel,
  marineWarningItem,
  marineWarningLines,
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
  recordRainAdvisoryItem,
  riverAdvisoryItem,
  riverColor,
  riverThresholdLine,
  roadClosureCategoryLabel,
  roadClosureItem,
  sedimentAdvisoryItem,
  telecomOutageAreaLine,
  telecomOutageItem,
  telecomOutageStatusLabel,
  tideStandardLine,
  tideStandardStateColor,
  tideStandardStateLabel,
  tornadoAdvisoryItem,
  volcanoAdvisoryItem,
  volcanoColor,
  volcanoLevelLabel,
  weatherInfoItem,
};
