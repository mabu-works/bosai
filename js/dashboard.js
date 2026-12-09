/* bosai — top-page dashboard (plain JS port of components/Dashboard.tsx).
   Live data comes from the A.A.S client store (js/lib/a2s.js): an SSE
   stream plus a 30-second REST recovery pass. The page composes the EEW
   and tsunami banners, the latest quake with its report/marker maps,
   saved places with their measured/forecast intensities, the weather
   and radar cards for one selected point, active warnings and typhoons,
   the advisory sections and the A.A.S status line. Rendering rebuilds
   the root HTML on each store change; canvas slots are rebuilt only
   when their data key changes, and form focus is preserved. */

import {
  a2sConnectionState,
  a2sDataUpdatedAt,
  activeEvacuations,
  activeFloods,
  activeHeatAlerts,
  activeLightning,
  activePowerOutages,
  activeRoadClosures,
  activeSediments,
  activeTelecomOutages,
  activeTyphoons,
  activeWarnings,
  currentEew,
  currentTsunami,
  dischargingDams,
  fetchA2sStatus,
  mergedQuakeList,
  recentForecasts,
  recentLiftedEvacuations,
  recentLiftedRoadClosures,
  recentLinearRains,
  recentMarineForecasts,
  recentMarineWarnings,
  recentOutlooks,
  recentQuakeAdvisories,
  recentRecordRains,
  recentTornadoes,
  recentVolcanoes,
  recentWeatherInfos,
  refreshA2sEvents,
  refreshA2sRoadClosureEvents,
  refreshA2sWaterEvents,
  riverAlerts,
  riverRecordCount,
  roadClosureRecordCount,
  setA2sOnChange,
  startA2sStream,
} from "./lib/a2s.js";
import {
  damAdvisoryItem,
  eewLgForecastLabel,
  evacuationColor,
  evacuationDistrictLines,
  evacuationLevelLabel,
  evacuationSourceLabel,
  evacuationTitle,
  floodAdvisoryItem,
  forecastItem,
  heatAdvisoryItem,
  issuedMeta,
  lightningItem,
  linearRainAdvisoryItem,
  marineForecastItem,
  marineWarningItem,
  outlookItem,
  powerOutageItem,
  quakeAdvisoryItem,
  quakeLgSummary,
  recordRainAdvisoryItem,
  riverAdvisoryItem,
  roadClosureItem,
  sedimentAdvisoryItem,
  telecomOutageItem,
  tornadoAdvisoryItem,
  volcanoAdvisoryItem,
  weatherInfoItem,
} from "./lib/kind-labels.js";
import {
  EEW_BANNER_WINDOW_MS,
  EVACUATION_LIFTED_WINDOW_MS,
  FORECAST_MODEL_NOTE,
  FORECAST_REFRESH_MS,
  GRADE_LABELS,
  RADAR_REFRESH_MS,
  REFRESH_MS,
  ROAD_CLOSURE_LIFTED_WINDOW_MS,
  TSUNAMI_CANCEL_BANNER_WINDOW_MS,
  tsunamiKindLabel,
  WMO_EMOJI,
  WMO_WEATHER,
  depthLabel,
  fetchJson,
  fmtTimeJst,
  formatRound,
  formatTemp,
  maxScaleText,
  parseAnyTime,
  parseJstTime,
  quakeKindLabel,
  radarFreshness,
  scaleLabel,
  showScaleBadge,
  tsunamiBannerVisible,
  tsunamiGradeLabel,
  warningsAreStale,
} from "./lib/core.js";
import { loadAndResolveQuakePoints } from "./lib/map-data.js";
import {
  buildEewFillCanvas,
  buildIntensityMarkerCanvas,
  buildIntensityReportCanvas,
  buildTsunamiCoastCanvas,
} from "./lib/map-render.js";
import {
  buildGeocodingUrl,
  eewLocalForecasts,
  loadPlaces,
  localMeasuredScale,
  parseGeocodingResults,
  savePlaces,
} from "./lib/places.js";
import { DEFAULT_WEATHER_POINT, drawRadar, fetchForecastSafe, fetchNowcastTargets } from "./lib/weather.js";
import { KIND_PAGES, kindPageHref } from "./lib/kind-pages.js";
import { esc, scaleBadge, fetchErrorHtml, canvasSlot } from "./common.js";
import { advisorySectionRender, renderFdmaSection, renderTideSection, eewHeadline, fmtDateTime } from "./kind.js";

// "HH:MM" only, for the hourly forecast strip.
function fmtHour(s) {
  const d = parseJstTime(s);
  if (!d) return s;
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

const root = document.getElementById("dashboard-root");

const state = {
  nowMs: Date.now(),
  status: null,
  places: loadPlaces(),
  query: "",
  placeMsg: "",
  weatherPoint: DEFAULT_WEATHER_POINT,
  forecast: null,
  forecastFetchedAt: null,
  weatherError: false,
  a2sFailed: false,
  a2sLoaded: false,
};

const slotKeys = new Map();
const advisoryState = new Map();
let forecastKey = "";
let forecastHas = false;
let radarKey = "";
let radarValidMs = null;
let radarFailed = false;

function slot(key, id) {
  return `<div class="canvas-slot" id="${id}" data-slot-key="${esc(key)}"></div>`;
}

function mountSlot(id, key, build) {
  if (slotKeys.get(id) === key) return;
  slotKeys.set(id, key);
  const host = document.getElementById(id);
  if (host) void canvasSlot(host, build);
}

function advisoryHost(id, title, items, opts = {}) {
  return `<div class="advisory-host" id="${id}" data-title="${esc(title)}"></div>`;
}

function mountAdvisory(id, title, items, opts = {}) {
  const host = document.getElementById(id);
  if (!host) return;
  if (!advisoryState.has(id)) advisoryState.set(id, { expanded: false });
  advisorySectionRender(host, { title, items, limit: opts.limit, updatedAt: opts.updatedAt }, advisoryState.get(id));
}

function render() {
  const nowMs = state.nowMs;
  // Preserve place-form focus/value across rebuilds.
  const active = document.activeElement;
  const focusId = active && root.contains(active) ? active.id : null;
  const selStart = focusId === "place-query" ? active.selectionStart : null;

  const eew = currentEew();
  const tsunami = currentTsunami();
  const quakes = mergedQuakeList(10);
  const latest = quakes[0] ?? null;
  const warnings = activeWarnings();
  const warningsStale = warningsAreStale(warnings, nowMs);
  const typhoons = activeTyphoons();
  const evacuations = activeEvacuations();
  const liftedEvacuations = recentLiftedEvacuations().filter((v) => {
    const t = parseJstTime(v.announcedAt ?? v.time)?.getTime() ?? null;
    return t !== null && nowMs - t <= EVACUATION_LIFTED_WINDOW_MS && t - nowMs <= 60_000;
  });
  const floods = activeFloods();
  const sediments = activeSediments();
  const tornadoes = recentTornadoes(5);
  const recordRains = recentRecordRains(5);
  const linearRains = recentLinearRains(5);
  const volcanoes = recentVolcanoes(5);
  const heatAlerts = activeHeatAlerts();
  const rivers = riverAlerts();
  const dams = dischargingDams();
  const quakeAdvisories = recentQuakeAdvisories(5);
  const weatherInfos = recentWeatherInfos(5);
  const powerOutages = activePowerOutages();
  const telecomOutages = activeTelecomOutages();
  const forecasts = recentForecasts(100);
  const outlooks = recentOutlooks(100);
  const marineWarnings = recentMarineWarnings(100);
  const marineForecasts = recentMarineForecasts(100);
  const lightning = activeLightning();
  const roadClosures = activeRoadClosures();
  const liftedRoadClosures = recentLiftedRoadClosures().filter((v) => {
    const t = parseAnyTime(v.updatedAt)?.getTime() ?? null;
    return t !== null && nowMs - t <= ROAD_CLOSURE_LIFTED_WINDOW_MS && t - nowMs <= 60_000;
  });
  const roadClosureNewest = roadClosures.reduce((max, v) => (max === null || v.time > max ? v.time : max), null);
  const sedimentItems = (() => {
    const byPref = new Map();
    for (const s of sediments) {
      const list = byPref.get(s.prefName) ?? [];
      list.push(s);
      byPref.set(s.prefName, list);
    }
    return [...byPref.entries()].map(([pref, list]) => {
      const first = list[0];
      const item = sedimentAdvisoryItem(first);
      return {
        ...item,
        key: `sediment-${pref}`,
        title: `土砂災害警戒情報 ${pref}`,
        lines: [`対象市町村: ${list.map((s) => s.cityName).join("、")}`, ...(first.headline ? [first.headline] : [])],
      };
    });
  })();

  const eewIssueMs = eew ? (parseJstTime(eew.issueTime)?.getTime() ?? null) : null;
  const showEew =
    eew !== null && eewIssueMs !== null && nowMs - eewIssueMs <= EEW_BANNER_WINDOW_MS && eewIssueMs - nowMs <= 60_000;
  const tsunamiMs = tsunami ? (parseJstTime(tsunami.time)?.getTime() ?? null) : null;
  const showTsunami = tsunamiBannerVisible(tsunami, nowMs);
  const showTsunamiCancel =
    tsunami !== null && tsunami.cancelled && tsunamiMs !== null && nowMs - tsunamiMs <= TSUNAMI_CANCEL_BANNER_WINDOW_MS;
  const placeForecasts = showEew && eew ? eewLocalForecasts(eew, state.places) : [];

  const connState = a2sConnectionState(nowMs);
  const dataUpdatedDate = parseAnyTime(a2sDataUpdatedAt());
  const riverTotal = state.status?.counts?.river ?? null;
  const riverApplied = riverRecordCount();
  const riverPartial = riverTotal !== null && riverTotal > 0 && riverApplied < riverTotal;
  const roadClosureTotal = state.status?.counts?.["road-closure"] ?? null;
  const roadClosureApplied = roadClosureRecordCount();
  const roadClosurePartial = roadClosureTotal !== null && roadClosureTotal > 0 && roadClosureApplied < roadClosureTotal;
  const radarFresh = radarValidMs !== null ? radarFreshness(new Date(radarValidMs), nowMs) : null;
  const forecast = state.forecast;
  const weatherPoint = state.weatherPoint;

  let html = `<div class="dashboard">`;

  if (showEew && eew) {
    const lgLabel = eewLgForecastLabel(eew);
    html += `<section class="banner ${eew.cancel ? "banner-cancel" : "banner-eew"}" aria-live="polite">
      <div class="banner-head"><strong>${esc(eewHeadline(eew))}</strong>${scaleBadge(eew.estScale, "lg")}</div>
      <p>${esc(fmtDateTime(eew.originTime))}ごろ ${esc(eew.hypocenter)} 深さ${esc(depthLabel(eew.estDepthKm))} ${eew.estMagnitude !== null ? `M${eew.estMagnitude}` : ""}${eew.isAssumption ? "（仮定震源要素）" : ""}</p>
      ${lgLabel ? `<p>${esc(lgLabel)}</p>` : ""}
      ${
        placeForecasts.length > 0
          ? `<ul class="place-forecasts">${placeForecasts
              .map((f) => `<li>${esc(f.place)}（${esc(f.areaName)}）: 予測震度 ${scaleBadge(f.scale, "sm")}</li>`)
              .join("")}</ul>`
          : ""
      }
      ${
        !eew.cancel
          ? `<table class="data-table"><thead><tr><th>地域</th><th>予測震度</th><th>到達予想</th></tr></thead><tbody>${[
              ...eew.areas,
            ]
              .sort((a, b) => b.scale - a.scale)
              .slice(0, 8)
              .map(
                (a) =>
                  `<tr><td>${esc(a.name)}</td><td>${esc(scaleLabel(a.scale))}${a.scaleTo === 99 ? "以上" : ""}</td><td>${esc(a.arrival ?? "―")}</td></tr>`,
              )
              .join("")}</tbody></table>
            ${slot(`eew-${eew.key}-${eew.serial ?? 0}`, "slot-eew")}`
          : ""
      }
    </section>`;
  }

  if (showTsunami && tsunami) {
    html += `<section class="banner banner-tsunami" aria-live="polite">
      <div class="banner-head"><strong>${esc(tsunamiGradeLabel(tsunami.grade, tsunami.areas) ?? "津波情報")}</strong><span>${esc(fmtDateTime(tsunami.time))}発表</span></div>
      <table class="data-table"><thead><tr><th>区域</th><th>種別</th><th>予想高さ</th><th>到達予想</th></tr></thead><tbody>${tsunami.areas
        .filter((a) => !a.cancelled)
        .map(
          (a) =>
            `<tr><td>${esc(a.name)}</td><td>${esc(GRADE_LABELS[a.grade] ?? "―")}</td><td>${esc(a.maxHeight ?? "―")}</td><td>${esc(a.arrival ?? "―")}</td></tr>`,
        )
        .join("")}</tbody></table>
      ${
        tsunami.observations.length > 0
          ? `<h3>津波の観測値</h3><table class="data-table"><thead><tr><th>観測地点</th><th>高さ</th><th>観測時刻</th><th>区分</th></tr></thead><tbody>${tsunami.observations
              .map(
                (o) =>
                  `<tr><td>${esc(o.station)}</td><td>${esc(o.heightLabel || "―")}</td><td>${esc(o.observedAt || "―")}</td><td>${o.offshore ? "沖合" : "沿岸"}</td></tr>`,
              )
              .join("")}</tbody></table>`
          : ""
      }
      ${slot(`tsunami-${tsunami.time}-${tsunami.grade}`, "slot-tsunami")}
    </section>`;
  }
  if (showTsunamiCancel) {
    html += `<section class="banner banner-cancel" aria-live="polite"><strong>津波警報・注意報は解除されました</strong><span>（${esc(fmtDateTime(tsunami?.time))}発表分）</span></section>`;
  }

  if (evacuations.length > 0 || liftedEvacuations.length > 0) {
    html += `<section class="card" aria-live="polite"><h2>避難情報</h2>`;
    for (const v of evacuations) {
      const districts = evacuationDistrictLines(v);
      const rest = v.districts.length - districts.length;
      const meta = [
        v.maxLevel !== null ? evacuationLevelLabel(v.maxLevel) : null,
        v.headline || null,
        v.announcedAt ? `${v.announcedAt}発表` : null,
        v.totalHouseholds !== null ? `対象 ${v.totalHouseholds.toLocaleString("ja-JP")}世帯` : null,
        v.totalPeople !== null ? `${v.totalPeople.toLocaleString("ja-JP")}人` : null,
      ]
        .filter(Boolean)
        .join(" ／ ");
      html += `<div class="advisory-block">
        <h3><span class="kind-chip" style="background:${esc(evacuationColor(v))}" aria-hidden="true"></span>${esc(evacuationTitle(v))}</h3>
        ${!v.official ? `<p class="evac-unofficial">⚠️ 非公式ソース（Yahoo!天気・災害）: この情報は公式ポータル由来ではありません。避難の判断は自治体・都道府県の公式発表を確認してください</p>` : ""}
        <p class="muted">${esc(meta)}</p>
        ${districts.length > 0 ? `<p>対象地区（${v.districts.length}地区）: ${esc(districts.join("、"))}${rest > 0 ? ` ほか${rest}地区` : ""}</p>` : ""}
        ${v.sourceUrl ? `<p class="muted">出典: <a href="${esc(v.sourceUrl)}" target="_blank" rel="noreferrer">${esc(evacuationSourceLabel(v))}</a>｜A.A.S 編集電文</p>` : ""}
      </div>`;
    }
    for (const v of liftedEvacuations) {
      html += `<p class="muted">${esc(evacuationTitle(v))}（${esc(fmtDateTime(v.announcedAt ?? v.time))}発表分）</p>`;
    }
    html += `</section>`;
  }

  // Latest quake.
  html += `<section class="card"><h2>最新の地震</h2>`;
  if (latest) {
    html += `<p class="quake-summary">${showScaleBadge(latest.maxScale) ? scaleBadge(latest.maxScale, "lg") : esc(maxScaleText(latest.maxScale))} ${esc(fmtDateTime(latest.time))}ごろ ${esc(latest.hypocenter)} ${latest.magnitude !== null ? `M${latest.magnitude}` : ""} 深さ${esc(depthLabel(latest.depthKm))}</p>
    <p class="muted">${esc(quakeKindLabel(latest))} ／ ${esc(tsunamiKindLabel(latest.tsunamiKind, latest.foreign))}${latest.maxPoint ? ` ／ 最大震度観測: ${esc(latest.maxPoint.addr)}（震度${esc(scaleLabel(latest.maxPoint.scale))}）ほか${latest.maxPoint.count}地点` : ""}${latest.lg ? ` ／ ${esc(quakeLgSummary(latest.lg))}` : ""}</p>
    ${
      state.places.length > 0
        ? `<ul class="place-forecasts">${state.places
            .map((p) => {
              const measured = localMeasuredScale(latest, p);
              return `<li>${esc(p.name)}: ${measured !== null ? `実測震度 ${scaleBadge(measured, "sm")}` : "実測震度 ―（観測点なし）"}</li>`;
            })
            .join("")}</ul>`
        : ""
    }
    ${slot(`report-${latest.id}-${latest.points.length}`, "slot-report")}
    ${slot(`marker-${latest.id}-${latest.points.length}`, "slot-marker")}
    <p><a href="/quake?id=${encodeURIComponent(latest.id)}">この地震の詳細</a> ／ <a href="/quakes">地震一覧</a></p>
    <ul class="quake-list">${quakes
      .slice(1, 6)
      .map(
        (q) =>
          `<li><a href="/quake?id=${encodeURIComponent(q.id)}">${showScaleBadge(q.maxScale) ? scaleBadge(q.maxScale, "sm") : esc(maxScaleText(q.maxScale))} ${esc(fmtDateTime(q.time))} ${esc(q.hypocenter)}${q.magnitude !== null ? ` M${q.magnitude}` : ""}</a></li>`,
      )
      .join("")}</ul>`;
  } else if (state.a2sFailed) {
    html += fetchErrorHtml("地震情報を取得できませんでした。");
  } else if (state.a2sLoaded) {
    html += `<p class="muted">現在、表示できる地震情報はありません。</p>`;
  } else {
    html += `<p class="muted">地震情報を取得しています…</p>`;
  }
  html += `</section>`;

  // Places.
  html += `<section class="card"><h2>登録地点</h2>`;
  if (state.places.length === 0) {
    html += `<p class="muted">地点を登録すると、その場所の実測震度と EEW 予測震度を表示します（この端末にのみ保存されます）。</p>`;
  } else {
    html += `<ul class="place-list">${state.places
      .map(
        (p, i) =>
          `<li><span>${esc(p.name)}${p.pref ? `（${esc(p.pref)}${esc(p.city)}）` : ""}</span><span class="place-actions"><button type="button" data-place-weather="${i}">天気・レーダー</button><button type="button" data-place-delete="${i}">削除</button></span></li>`,
      )
      .join("")}</ul>`;
  }
  html += `<div class="place-form">
      <input type="text" id="place-query" value="${esc(state.query)}" placeholder="地名・住所で検索（例: 高崎駅）" aria-label="地点検索">
      <button type="button" id="place-add">追加</button>
      <button type="button" id="place-current">現在地を使う</button>
    </div>
    ${state.placeMsg ? `<p class="muted">${esc(state.placeMsg)}</p>` : ""}
  </section>`;

  // Weather.
  html += `<section class="card"><h2>天気（${esc(weatherPoint.name)}）</h2>`;
  if (forecast) {
    html += `<p class="weather-current"><span class="weather-emoji">${esc(WMO_EMOJI[forecast.current.code ?? -1] ?? "")}</span>${esc(WMO_WEATHER[forecast.current.code ?? -1] ?? "―")} ${esc(formatTemp(forecast.current.temp))} 風速${esc(formatRound(forecast.current.windSpeed))}m/s 降水${esc(formatRound(forecast.current.precip))}mm</p>
    <div class="weather-hours">${forecast.hours
      .slice(0, 24)
      .map(
        (h) =>
          `<div class="weather-hour"><span>${esc(fmtHour(h.time))}</span><span>${esc(WMO_EMOJI[h.code ?? -1] ?? "")}</span><span>${esc(formatTemp(h.temp))}</span><span class="muted">${h.pop !== null ? `${h.pop}%` : "―"}</span></div>`,
      )
      .join("")}</div>
    <table class="data-table"><thead><tr><th>日付</th><th>天気</th><th>最高</th><th>最低</th><th>降水確率</th></tr></thead><tbody>${forecast.days
      .map((d) => {
        const dt = parseJstTime(d.date);
        return `<tr><td>${dt ? `${dt.getMonth() + 1}/${dt.getDate()}` : esc(d.date)}</td><td>${esc(WMO_EMOJI[d.code ?? -1] ?? "")} ${esc(WMO_WEATHER[d.code ?? -1] ?? "―")}</td><td>${esc(formatTemp(d.tMax))}</td><td>${esc(formatTemp(d.tMin))}</td><td>${d.popMax !== null ? `${d.popMax}%` : "―"}</td></tr>`;
      })
      .join("")}</tbody></table>
    <p class="muted">${esc(FORECAST_MODEL_NOTE)}${state.forecastFetchedAt !== null ? `（${esc(fmtTimeJst(new Date(state.forecastFetchedAt)))} 取得）` : ""}</p>`;
  } else if (state.weatherError) {
    html += `<p class="muted">天気を取得できませんでした。 <button type="button" id="weather-retry">再試行</button></p>`;
  } else {
    html += `<p class="muted">天気を取得しています…</p>`;
  }
  html += `</section>`;

  // Radar.
  html += `<section class="card"><h2>雨雲レーダー（${esc(weatherPoint.name)}）</h2><canvas id="radar-canvas" class="radar-canvas"></canvas>${
    radarFailed
      ? `<p class="muted">レーダー情報を取得できませんでした</p>`
      : radarFresh
        ? `<p class="muted">${esc(radarFresh.text)}${radarFresh.stale ? "（古い可能性があります）" : ""}</p>`
        : ""
  }</section>`;

  // Warnings.
  if (warnings.length > 0) {
    html += `<section class="card"><h2>気象警報・注意報</h2>`;
    if (warningsStale) {
      html += `<p class="muted">警報・注意報は、気象庁の新しい防災気象情報への移行作業中のため表示を停止しています</p>`;
    } else {
      for (const w of warnings) {
        const meta = issuedMeta(w.reportDatetime);
        html += `<div class="warning-block"><h3>${esc(w.prefName)} ${esc(w.areaName)}</h3>${meta ? `<p class="muted">${esc(meta)}</p>` : ""}<p class="muted">${esc(w.headline)}</p><ul class="warning-items">${w.warnings
          .map(
            (item) =>
              `<li${item.status.includes("解除") ? ` class="muted"` : ""}>${esc(item.name)}（${esc(item.status)}）</li>`,
          )
          .join("")}</ul></div>`;
      }
    }
    html += `</section>`;
  }

  // Typhoons.
  if (typhoons.length > 0) {
    html += `<section class="card"><h2>台風情報</h2>${typhoons
      .map(
        (t) =>
          `<div class="typhoon-block"><h3>台風第${esc(t.number ?? "―")}号（${esc(t.name)}）</h3>${t.lines.map((line) => `<p>${esc(line)}</p>`).join("")}</div>`,
      )
      .join("")}</section>`;
  }

  const advisories = [
    ["adv-power", "停電情報", powerOutages.map(powerOutageItem), { limit: 20 }],
    ["adv-telecom", "通信障害情報", telecomOutages.map(telecomOutageItem), { limit: 20 }],
    ["adv-quake-advisory", "地震関連の臨時・解説情報", quakeAdvisories.map(quakeAdvisoryItem), {}],
    ["adv-flood", "指定河川洪水予報", floods.map(floodAdvisoryItem), {}],
    ["adv-sediment", "土砂災害警戒情報", sedimentItems, {}],
    ["adv-tornado", "竜巻注意情報", tornadoes.map(tornadoAdvisoryItem), {}],
    ["adv-record-rain", "記録的短時間大雨情報", recordRains.map(recordRainAdvisoryItem), {}],
    ["adv-linear-rain", "顕著な大雨に関する情報", linearRains.map(linearRainAdvisoryItem), {}],
    ["adv-weather-info", "気象情報", weatherInfos.map(weatherInfoItem), {}],
    [
      "adv-forecast",
      "天気予報",
      forecasts.map(forecastItem),
      { limit: 5, updatedAt: forecasts[0]?.reportDatetime ?? null },
    ],
    [
      "adv-outlook",
      "見通し情報",
      outlooks.map(outlookItem),
      { limit: 5, updatedAt: outlooks[0]?.reportDatetime ?? null },
    ],
    [
      "adv-marine-warning",
      "海上警報",
      marineWarnings.map(marineWarningItem),
      { limit: 5, updatedAt: marineWarnings[0]?.reportDatetime ?? null },
    ],
    [
      "adv-marine-forecast",
      "海上予報",
      marineForecasts.map(marineForecastItem),
      { limit: 5, updatedAt: marineForecasts[0]?.reportDatetime ?? null },
    ],
    ["adv-lightning", "雷活動度", lightning.map(lightningItem), { limit: 20 }],
    ["adv-volcano", "火山情報", volcanoes.map(volcanoAdvisoryItem), {}],
    ["adv-heat", "熱中症警戒アラート", heatAlerts.map(heatAdvisoryItem), {}],
    ["adv-river", "河川の状態（氾濫注意水位超過）", rivers.map(riverAdvisoryItem), {}],
    ["adv-dam", "ダム放流", dams.map(damAdvisoryItem), { limit: 20 }],
  ];
  for (const [id, title, items, opts] of advisories) {
    html += advisoryHost(id, title, items, opts);
    if (id === "adv-dam" && riverPartial) {
      html += `<p class="muted">河川データは取得途中です（${riverApplied.toLocaleString("ja-JP")} / ${riverTotal.toLocaleString("ja-JP")} 観測点）。氾濫注意を超えた観測点がまだ表示されていない場合があります。</p>`;
    }
  }
  html += advisoryHost("adv-road", "道路規制情報", roadClosures.map(roadClosureItem), { limit: 20 });
  if (roadClosurePartial) {
    html += `<p class="muted">道路規制情報は取得途中です（${roadClosureApplied.toLocaleString("ja-JP")} / ${roadClosureTotal.toLocaleString("ja-JP")} 件）。まだ表示されていない規制がある場合があります。</p>`;
  }
  html += advisoryHost("adv-road-lifted", "道路規制情報（解除）", liftedRoadClosures.map(roadClosureItem), {
    limit: 20,
  });
  html += `<div id="section-tide"></div><div id="section-fdma"></div>`;

  html += `<section class="card"><h2>情報の種類（全27種別）</h2><ul class="kind-index">${KIND_PAGES.map(
    (p) => `<li><a href="${esc(kindPageHref(p))}">${esc(p.label)}</a></li>`,
  ).join("")}</ul></section>`;

  const statusText =
    connState === "connected"
      ? state.status?.eewDelivery
        ? "A.A.S: 接続中（EEW配信あり）"
        : "A.A.S: 接続中"
      : connState === "reconnecting"
        ? "A.A.S: 再接続中…"
        : "A.A.S: 接続できません";
  html += `<p class="status-line muted">${esc(statusText)}${dataUpdatedDate ? ` ｜ 最終更新 ${esc(fmtTimeJst(dataUpdatedDate))}（日本時間）${connState !== "connected" ? "（更新が止まっています）" : ""}` : ""}</p>`;
  html += `</div>`;

  root.innerHTML = html;

  // Canvas slots (rebuilt only when their data key changes).
  if (showEew && eew && !eew.cancel) {
    mountSlot("slot-eew", `eew-${eew.key}-${eew.serial ?? 0}`, async () => {
      const result = await buildEewFillCanvas(eew, eewHeadline(eew));
      return result ? result.canvas : null;
    });
  }
  if (showTsunami && tsunami) {
    mountSlot("slot-tsunami", `tsunami-${tsunami.time}-${tsunami.grade}`, () => buildTsunamiCoastCanvas(tsunami));
  }
  if (latest) {
    mountSlot("slot-report", `report-${latest.id}-${latest.points.length}`, async () => {
      const { points } = await loadAndResolveQuakePoints(latest);
      return buildIntensityReportCanvas(points, latest, { places: state.places });
    });
    mountSlot("slot-marker", `marker-${latest.id}-${latest.points.length}`, async () => {
      const { points } = await loadAndResolveQuakePoints(latest);
      return buildIntensityMarkerCanvas(points, latest, { places: state.places });
    });
  }

  // Advisory sections and store-driven sections.
  for (const [id, title, items, opts] of advisories) {
    mountAdvisory(id, title, items, opts);
  }
  mountAdvisory("adv-road", "道路規制情報", roadClosures.map(roadClosureItem), {
    limit: 20,
    updatedAt: roadClosureNewest,
  });
  mountAdvisory("adv-road-lifted", "道路規制情報（解除）", liftedRoadClosures.map(roadClosureItem), { limit: 20 });
  const tideHost = document.getElementById("section-tide");
  if (tideHost) renderTideSection(tideHost);
  const fdmaHost = document.getElementById("section-fdma");
  if (fdmaHost) renderFdmaSection(fdmaHost);

  wireInteractions();
  void drawRadarOnce();
  if (focusId) {
    const el = document.getElementById(focusId);
    if (el) {
      el.focus();
      if (selStart !== null && el.setSelectionRange) el.setSelectionRange(selStart, selStart);
    }
  }
}

function updatePlaces(next) {
  state.places = next;
  savePlaces(next);
  render();
}

function wireInteractions() {
  const queryInput = document.getElementById("place-query");
  if (queryInput) {
    queryInput.addEventListener("input", (e) => {
      state.query = e.target.value;
    });
    queryInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void onAddPlace();
      }
    });
  }
  const addBtn = document.getElementById("place-add");
  if (addBtn) addBtn.addEventListener("click", () => void onAddPlace());
  const curBtn = document.getElementById("place-current");
  if (curBtn) curBtn.addEventListener("click", onUseCurrentLocation);
  const retryBtn = root.querySelector(".retry-btn");
  if (retryBtn) retryBtn.addEventListener("click", () => refresh());
  const weatherRetry = document.getElementById("weather-retry");
  if (weatherRetry)
    weatherRetry.addEventListener("click", () => {
      forecastKey = "";
      forecastHas = false;
      state.forecast = null;
      state.weatherError = false;
      void loadForecast(true);
    });
  for (const btn of root.querySelectorAll("[data-place-weather]")) {
    btn.addEventListener("click", () => {
      const p = state.places[Number(btn.dataset.placeWeather)];
      if (p) {
        state.weatherPoint = { name: p.name, lat: p.lat, lon: p.lon };
        forecastKey = "";
        forecastHas = false;
        state.forecast = null;
        state.forecastFetchedAt = null;
        state.weatherError = false;
        radarKey = "";
        render();
        void loadForecast(false);
      }
    });
  }
  for (const btn of root.querySelectorAll("[data-place-delete]")) {
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.placeDelete);
      updatePlaces(state.places.filter((_, j) => j !== i));
    });
  }
}

async function onAddPlace() {
  const q = state.query.trim();
  if (!q) return;
  state.placeMsg = "検索しています…";
  render();
  const data = await fetchJson(buildGeocodingUrl(q), 12_000);
  const results = parseGeocodingResults(data);
  if (results.length === 0) {
    state.placeMsg = "場所が見つかりませんでした。";
    render();
    return;
  }
  const r = results[0];
  state.query = "";
  state.placeMsg = `「${r.label}」を追加しました。`;
  updatePlaces([...state.places, { name: r.name, lat: r.lat, lon: r.lon, city: r.city, pref: r.pref, area: r.area }]);
}

function onUseCurrentLocation() {
  if (!("geolocation" in navigator)) {
    state.placeMsg = "このブラウザでは位置情報が使えません。";
    render();
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      state.placeMsg = "現在地を追加しました。";
      updatePlaces([
        ...state.places,
        { name: "現在地", lat: pos.coords.latitude, lon: pos.coords.longitude, city: "", pref: "", area: "" },
      ]);
    },
    () => {
      state.placeMsg = "位置情報を取得できませんでした。";
      render();
    },
  );
}

async function loadForecast(force) {
  const key = `${state.weatherPoint.lat},${state.weatherPoint.lon}`;
  if (!force && forecastKey === key && forecastHas) return;
  const isNewPoint = forecastKey !== key;
  forecastKey = key;
  if (isNewPoint) {
    forecastHas = false;
    state.forecast = null;
    state.forecastFetchedAt = null;
    state.weatherError = false;
  }
  const f = await fetchForecastSafe(state.weatherPoint.lat, state.weatherPoint.lon);
  if (forecastKey !== key) return;
  if (f) {
    forecastHas = true;
    state.forecast = f;
    state.forecastFetchedAt = Date.now();
    state.weatherError = false;
  } else if (!forecastHas) {
    state.weatherError = true;
  }
  render();
}

async function drawRadarOnce() {
  const canvas = document.getElementById("radar-canvas");
  if (!canvas) return;
  const key = `${state.weatherPoint.lat},${state.weatherPoint.lon}`;
  if (radarKey === key) return;
  radarKey = key;
  try {
    const target = await fetchNowcastTargets();
    if (radarKey !== key) return;
    const current = document.getElementById("radar-canvas");
    if (!current) return;
    await drawRadar(current, state.weatherPoint.lat, state.weatherPoint.lon, target);
    radarFailed = false;
    radarValidMs = target ? target.valid.getTime() : null;
  } catch {
    radarFailed = true;
  }
  render();
}

function refresh() {
  void refreshA2sEvents().then((ok) => {
    state.a2sFailed = !ok;
    if (ok) state.a2sLoaded = true;
    render();
  });
  void refreshA2sWaterEvents();
  void refreshA2sRoadClosureEvents();
  void fetchA2sStatus()
    .then((s) => {
      if (s) {
        state.status = s;
        render();
      }
    })
    .catch(() => {});
  state.nowMs = Date.now();
}

// Live store: stream + periodic REST recovery + status.
setA2sOnChange(() => render());
startA2sStream();
refresh();
render();
void loadForecast(false);
setInterval(refresh, REFRESH_MS);
setInterval(() => {
  radarKey = "";
  void drawRadarOnce();
}, RADAR_REFRESH_MS);
setInterval(() => {
  void loadForecast(true);
}, FORECAST_REFRESH_MS);
