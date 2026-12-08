"use client";

/* bosai — top-page dashboard.
   Live data comes from the A.A.S client store (lib/a2s.ts): an SSE
   stream plus a 30-second REST recovery pass. The page composes the EEW
   and tsunami banners, the latest quake with its report map,
   saved places with their measured/forecast intensities, the weather
   and radar cards for one selected point, active warnings and typhoons,
   and the A.A.S status line.
   📋 Top-page simplification (DESIGN #28): the top page is a calm
   overview — alert-grade sections render in full, bulk sections lead
   with a summary of the newest 10 (5 for the telegram kinds), and
   detail lives on the subpages (the quake marker map is on /quake,
   next to the report map and the full intensity tables). */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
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
  recentFdmaReports,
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
  tideStations,
  type A2sStatus,
  type EewValue,
  type FdmaDamageFiguresValue,
  type FdmaDamageRowValue,
} from "@/lib/a2s";
import {
  FDMA_COLOR,
  FDMA_HOUSE_FIGURES,
  FDMA_HUMAN_FIGURES,
  damAdvisoryItem,
  eewLgForecastLabel,
  evacuationColor,
  evacuationDistrictLines,
  evacuationLevelLabel,
  evacuationSourceLabel,
  evacuationTitle,
  fdmaFigure,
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
  tideStandardLine,
  tideStandardStateColor,
  tideStandardStateLabel,
  tornadoAdvisoryItem,
  volcanoAdvisoryItem,
  weatherInfoItem,
  type AdvisoryItem,
} from "@/lib/kind-labels";
import {
  cappedItems,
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
  fmtTime,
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
} from "@/lib/core";
import { loadAndResolveQuakePoints } from "@/lib/map-data";
import { buildEewFillCanvas, buildIntensityReportCanvas, buildTsunamiCoastCanvas } from "@/lib/map-render";
import {
  buildGeocodingUrl,
  eewLocalForecasts,
  loadPlaces,
  localMeasuredScale,
  parseGeocodingResults,
  savePlaces,
  type Place,
} from "@/lib/places";
import { DEFAULT_WEATHER_POINT, drawRadar, fetchForecastSafe, fetchNowcastTargets, type Forecast } from "@/lib/weather";
import CanvasSlot from "./CanvasSlot";
import FetchError from "./FetchError";
import ScaleBadge from "./ScaleBadge";

// 🕐 "M/D HH:MM" from a JST timestamp string (fmtTime already includes
// the date).
function fmtDateTime(s: string | null | undefined): string {
  const d = parseJstTime(s ?? null);
  if (!d) return s ? String(s) : "―";
  return fmtTime(d);
}

// 🕐 "HH:MM" only, for the hourly forecast strip.
function fmtHour(s: string): string {
  const d = parseJstTime(s);
  if (!d) return s;
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

// 🚨 The EEW headline shown in the banner and the map panel.
function eewHeadline(eew: EewValue): string {
  const base = eew.cancel ? "緊急地震速報（取消）" : eew.isWarn ? "緊急地震速報（警報）" : "緊急地震速報（予報）";
  const serial = eew.serial ? ` 第${eew.serial}報` : "";
  return base + serial + (eew.isFinal ? "（最終）" : "");
}

// 📋 One dashboard card for an advisory kind, rendered from the
// generic advisory items (lib/kind-labels.ts): a colour chip in the
// bot's severity colour, the title, a meta line and body lines.
// Kinds without a bosai map surface ship as this panel/list form.
// 📋 Display volume (DESIGN #22): sections whose kind is bulk /
// periodic pass a `limit` and lead with a summary — the newest
// `limit` items, the total count and the section's newest source
// timestamp — with a client-side expand for the rest. Alert-grade
// sections omit the limit and always render in full.
function AdvisorySection({
  title,
  items,
  limit,
  updatedAt,
}: {
  title: string;
  items: AdvisoryItem[];
  limit?: number;
  updatedAt?: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  if (items.length === 0) return null;
  const { shown, hiddenCount } = cappedItems(items, limit, expanded);
  const collapsible = limit !== undefined && items.length > limit;
  return (
    <section className="card">
      <h2>{title}</h2>
      {updatedAt ? <p className="muted">最終更新 {fmtDateTime(updatedAt)}</p> : null}
      {shown.map((item) => (
        <div key={item.key} className="advisory-block">
          <h3>
            <span className="kind-chip" style={{ background: item.color }} aria-hidden="true" />
            {item.title}
          </h3>
          {item.meta ? <p className="muted">{item.meta}</p> : null}
          {item.lines.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      ))}
      {hiddenCount > 0 ? (
        <p className="muted">
          全{items.length}件中 {shown.length}件を表示{" "}
          <button type="button" onClick={() => setExpanded(true)}>
            すべて表示
          </button>
        </p>
      ) : collapsible && expanded ? (
        <p className="muted">
          全{items.length}件を表示中{" "}
          <button type="button" onClick={() => setExpanded(false)}>
            一部のみ表示
          </button>
        </p>
      ) : null}
    </section>
  );
}

// 🚒 One FDMA damage table （人的 or 住家）: prefecture rows plus
// the total row. Blank source cells render "―" (unreported) via
// fdmaFigure; the distinction from an explicit 0 is the point of
// the table, so no cell is ever dropped.
function FdmaDamageTable({
  caption,
  figures,
  rows,
  total,
}: {
  caption: string;
  figures: { key: keyof FdmaDamageFiguresValue; label: string }[];
  rows: FdmaDamageRowValue[];
  total: FdmaDamageRowValue;
}) {
  return (
    <>
      <h4>{caption}</h4>
      <table className="data-table">
        <thead>
          <tr>
            <th>都道府県</th>
            {figures.map((f) => (
              <th key={f.key}>{f.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...rows, total].map((row) => (
            <tr key={row.name}>
              <td>{row.name}</td>
              {figures.map((f) => (
                <td key={f.key}>{fdmaFigure(row[f.key])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

// 🚒 The FDMA damage-report panel (DESIGN #20): a dedicated
// section, not the generic advisory shape — the structured
// damage tables are the content. HQ entries are bounded like
// the other panels' lists.
const FDMA_HQ_LIMIT = 10;
function FdmaSection() {
  const reports = recentFdmaReports(3);
  if (reports.length === 0) return null;
  return (
    <section className="card">
      <h2>災害被害報（消防庁）</h2>
      {reports.map((v) => {
        const hqShown = v.hq.slice(0, FDMA_HQ_LIMIT);
        const hqRest = v.hq.length - hqShown.length;
        return (
          <div key={v.key} className="advisory-block">
            <h3>
              <span className="kind-chip" style={{ background: FDMA_COLOR }} aria-hidden="true" />
              {v.titleCore}（第{v.reportNo}報）
            </h3>
            <p className="muted">
              {[
                `${fmtDateTime(v.publishedAt)}公表`,
                v.issuer,
                v.areas.length > 0 ? `対象地域: ${v.areas.join("、")}` : null,
              ]
                .filter(Boolean)
                .join(" ／ ")}
            </p>
            <FdmaDamageTable caption="人的被害" figures={FDMA_HUMAN_FIGURES} rows={v.damagePrefectures} total={v.damageTotal} />
            <FdmaDamageTable caption="住家被害" figures={FDMA_HOUSE_FIGURES} rows={v.damagePrefectures} total={v.damageTotal} />
            {v.evacuationNote ? <p>{v.evacuationNote}</p> : null}
            {v.evacuationPrefectures.length > 0 ? (
              <>
                <h4>避難指示等の状況</h4>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>都道府県</th>
                      <th>緊急安全確保 市区町村</th>
                      <th>緊急安全確保 世帯</th>
                      <th>緊急安全確保 人数</th>
                      <th>避難指示 市区町村</th>
                      <th>避難指示 世帯</th>
                      <th>避難指示 人数</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...v.evacuationPrefectures, ...(v.evacuationTotal ? [v.evacuationTotal] : [])].map((row) => (
                      <tr key={row.name}>
                        <td>{row.name}</td>
                        <td>{fdmaFigure(row.emergencyMunicipalities)}</td>
                        <td>{fdmaFigure(row.emergencyHouseholds)}</td>
                        <td>{fdmaFigure(row.emergencyPersons)}</td>
                        <td>{fdmaFigure(row.instructionMunicipalities)}</td>
                        <td>{fdmaFigure(row.instructionHouseholds)}</td>
                        <td>{fdmaFigure(row.instructionPersons)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : null}
            {hqShown.length > 0 ? (
              <p>
                災害対策本部等:{" "}
                {hqShown
                  .map(
                    (h) =>
                      `${h.prefecture}${h.body ? ` ${h.body}` : ""}${h.establishedText ? `（${h.establishedText}設置${h.abolishedText ? `、${h.abolishedText}廃止` : ""}）` : ""}`
                  )
                  .join("、")}
                {hqRest > 0 ? ` ほか${hqRest}件` : ""}
              </p>
            ) : null}
            {v.sourceUrl ? (
              <p className="muted">
                出典:{" "}
                <a href={v.sourceUrl} target="_blank" rel="noreferrer">
                  消防庁 被害報（PDF）
                </a>
                ｜A.A.S 編集電文
              </p>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}

// 🌊 The tide station table (DESIGN #20): all retained stations
// in the accessor's order (warning-standard stations first, then
// today's largest departures), bounded for the dashboard with
// the full count stated — the bound is a summary-first cap with
// a client-side expand since DESIGN #22. Levels are cm on each
// station's datum.
const TIDE_TABLE_LIMIT = 10;
function TideSection() {
  const [expanded, setExpanded] = useState(false);
  const stations = tideStations();
  if (stations.length === 0) return null;
  // 📋 Summary-first like the other bulk sections (DESIGN #22):
  // the accessor's order (warning-standard stations first) keeps
  // the most relevant stations in the collapsed view.
  const { shown } = cappedItems(stations, TIDE_TABLE_LIMIT, expanded);
  const latestObserved = stations.reduce<string | null>(
    (acc, v) => (acc === null || v.observedAt > acc ? v.observedAt : acc),
    null,
  );
  const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  return (
    <section className="card">
      <h2>潮位観測情報</h2>
      <table className="data-table">
        <thead>
          <tr>
            <th>観測点</th>
            <th>運営</th>
            <th>潮位</th>
            <th>天文潮位</th>
            <th>偏差</th>
            <th>本日最大（潮位／偏差）</th>
            <th>観測時刻</th>
            <th>基準</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((v) => (
            <tr key={v.key}>
              <td>
                {v.stationName}
                {v.cityName ? `（${v.cityName}）` : ""}
              </td>
              <td>{v.operatorName}</td>
              <td>{v.levelCm}cm</td>
              <td>{v.astroCm}cm</td>
              <td>{signed(v.departureCm)}cm</td>
              <td>
                {v.maxLevelCm}cm／{signed(v.maxDepartureCm)}cm
              </td>
              <td>{fmtDateTime(v.observedAt)}</td>
              <td>
                <span className="kind-chip" style={{ background: tideStandardStateColor(v.standardState) }} aria-hidden="true" />{" "}
                {tideStandardStateLabel(v.standardState)}
                {tideStandardLine(v) ? (
                  <>
                    <br />
                    <span className="muted">{tideStandardLine(v)}</span>
                  </>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">
        全{stations.length}地点{shown.length < stations.length ? `（偏差の大きい上位${shown.length}地点を表示）` : ""}。潮位は各観測点の基準面からの値です。
        {latestObserved ? ` 最新の観測は ${fmtDateTime(latestObserved)}。` : ""}
        {stations.length > TIDE_TABLE_LIMIT ? (
          <>
            {" "}
            <button type="button" onClick={() => setExpanded((e) => !e)}>
              {expanded ? `上位${TIDE_TABLE_LIMIT}地点のみ表示` : "すべて表示"}
            </button>
          </>
        ) : null}
      </p>
    </section>
  );
}

interface WeatherPoint {
  name: string;
  lat: number;
  lon: number;
}

export default function Dashboard() {
  const [, setTick] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [status, setStatus] = useState<A2sStatus | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [query, setQuery] = useState("");
  const [placeMsg, setPlaceMsg] = useState("");
  const [weatherPoint, setWeatherPoint] = useState<WeatherPoint>(DEFAULT_WEATHER_POINT);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [forecastFetchedAt, setForecastFetchedAt] = useState<number | null>(null);
  const [weatherError, setWeatherError] = useState(false);
  const [weatherRetry, setWeatherRetry] = useState(0);
  const [forecastCycle, setForecastCycle] = useState(0);
  const [radarCycle, setRadarCycle] = useState(0);
  const [radarValidMs, setRadarValidMs] = useState<number | null>(null);
  const [radarFailed, setRadarFailed] = useState(false);
  const radarRef = useRef<HTMLCanvasElement>(null);
  // 📡 Outcome of the latest REST recovery pass, for the quake
  // panel's error state (判断記録 #21): a failed pass with nothing
  // to show must read as failure, not as endless loading.
  const [a2sFailed, setA2sFailed] = useState(false);
  const [a2sLoaded, setA2sLoaded] = useState(false);
  const refreshRef = useRef<() => void>(() => {});

  // 📡 Live store: stream + periodic REST recovery + status.
  useEffect(() => {
    setA2sOnChange(() => setTick((t) => t + 1));
    startA2sStream();
    const refresh = () => {
      void refreshA2sEvents().then((ok) => {
        setA2sFailed(!ok);
        if (ok) setA2sLoaded(true);
      });
      // 🏞️ River / dam / tide current values are REST-only (the
      // hub excludes them from the SSE replay), so they are seeded
      // by their own kind queries on the same cycle.
      void refreshA2sWaterEvents();
      // 🛣️ Road closures are REST-only the same way (a ~1,300-
      // record snapshot the hub excludes from the SSE replay);
      // lifts alone arrive live over SSE.
      void refreshA2sRoadClosureEvents();
      void fetchA2sStatus()
        .then((s) => {
          if (s) setStatus(s);
        })
        .catch(() => {
          // 📌 The failure itself is the signal: the connection
          // state (lib/a2s health) ages out and the status line
          // stops claiming 接続中. The last good status stays for
          // its counts.
        });
      setNowMs(Date.now());
    };
    refreshRef.current = refresh;
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => {
      clearInterval(timer);
      setA2sOnChange(null);
    };
  }, []);

  // 🌧️🌦️ Radar and forecast re-fetch cycles while the dashboard
  // stays open (判断記録 #21): the radar used to be drawn once per
  // point and then froze, freshness label included.
  useEffect(() => {
    const radarTimer = setInterval(() => setRadarCycle((c) => c + 1), RADAR_REFRESH_MS);
    const forecastTimer = setInterval(() => setForecastCycle((c) => c + 1), FORECAST_REFRESH_MS);
    return () => {
      clearInterval(radarTimer);
      clearInterval(forecastTimer);
    };
  }, []);

  // 📍 Saved places (localStorage).
  useEffect(() => {
    setPlaces(loadPlaces());
  }, []);

  // 🌦️ Forecast for the selected point. fetchForecastSafe never
  // rejects: a failed or unparsable fetch resolves to null and lands
  // in the error state, never in an endless loading message.
  // 📌 The periodic cycle (forecastCycle) refreshes in place: the
  // current forecast stays on screen until its replacement lands,
  // and a failed cycle refresh keeps it too — its 取得 label shows
  // its age. Only a point change or an explicit retry clears it.
  const forecastKeyRef = useRef("");
  const forecastHasRef = useRef(false);
  useEffect(() => {
    let cancelled = false;
    const key = `${weatherPoint.lat},${weatherPoint.lon}#${weatherRetry}`;
    if (forecastKeyRef.current !== key) {
      forecastKeyRef.current = key;
      forecastHasRef.current = false;
      setForecast(null);
      setForecastFetchedAt(null);
      setWeatherError(false);
    }
    void fetchForecastSafe(weatherPoint.lat, weatherPoint.lon).then((f) => {
      if (cancelled) return;
      if (f) {
        forecastHasRef.current = true;
        setForecast(f);
        setForecastFetchedAt(Date.now());
      } else if (!forecastHasRef.current) {
        setWeatherError(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [weatherPoint, weatherRetry, forecastCycle]);

  // 🌧️ Radar for the selected point, re-drawn on the radar cycle.
  // The frame's valid time is kept as state and the freshness label
  // is derived at render time from nowMs, so the age advances
  // instead of freezing at draw time (判断記録 #21).
  useEffect(() => {
    let cancelled = false;
    const canvas = radarRef.current;
    if (!canvas) return;
    void (async () => {
      try {
        const target = await fetchNowcastTargets();
        if (cancelled) return;
        await drawRadar(canvas, weatherPoint.lat, weatherPoint.lon, target);
        if (cancelled) return;
        setRadarFailed(false);
        setRadarValidMs(target ? target.valid.getTime() : null);
      } catch {
        if (!cancelled) setRadarFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [weatherPoint, radarCycle]);

  const updatePlaces = (next: Place[]) => {
    setPlaces(next);
    savePlaces(next);
  };

  const onAddPlace = async () => {
    const q = query.trim();
    if (!q) return;
    setPlaceMsg("検索しています…");
    const data = await fetchJson(buildGeocodingUrl(q), 12_000);
    const results = parseGeocodingResults(data);
    if (results.length === 0) {
      setPlaceMsg("場所が見つかりませんでした。");
      return;
    }
    const r = results[0];
    updatePlaces([...places, { name: r.name, lat: r.lat, lon: r.lon, city: r.city, pref: r.pref, area: r.area }]);
    setQuery("");
    setPlaceMsg(`「${r.label}」を追加しました。`);
  };

  const onUseCurrentLocation = () => {
    if (!("geolocation" in navigator)) {
      setPlaceMsg("このブラウザでは位置情報が使えません。");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        updatePlaces([
          ...places,
          { name: "現在地", lat: pos.coords.latitude, lon: pos.coords.longitude, city: "", pref: "", area: "" },
        ]);
        setPlaceMsg("現在地を追加しました。");
      },
      () => setPlaceMsg("位置情報を取得できませんでした。")
    );
  };

  const eew = currentEew();
  const tsunami = currentTsunami();
  const quakes = mergedQuakeList(10);
  const latest = quakes[0] ?? null;
  const warnings = activeWarnings();
  // ⚠️ Freshness guard: frozen pre-migration warning data must not
  // be presented as current (判断記録 #12).
  const warningsStale = warningsAreStale(warnings, nowMs);
  const typhoons = activeTyphoons();
  // 📋 The advisory kinds (family unification stage 3): every kind
  // the hub retains now reaches a dashboard surface.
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
  // 📋 Coverage expansion kinds (DESIGN #18): quake advisories and
  // weather information as recent telegram lists, outages as the
  // active set.
  const quakeAdvisories = recentQuakeAdvisories(5);
  const weatherInfos = recentWeatherInfos(5);
  const powerOutages = activePowerOutages();
  // 📶 Telecom outages (DESIGN #19): the active set, like power
  // outages — a recovered delivery removes the carrier's entry.
  const telecomOutages = activeTelecomOutages();
  // 📋 Parity expansion kinds (DESIGN #20): the hub v0.12.0
  // telegram kinds as recent lists, lightning as the active set.
  // Tide and FDMA reports render through their dedicated sections
  // below (station table / damage tables).
  // 📋 The bulk telegram kinds are fetched at the store's full
  // retention (100) and capped at render time instead (DESIGN
  // #22): the section leads with the newest 5 and expands
  // client-side, so the count it shows is the real one.
  const forecasts = recentForecasts(100);
  const outlooks = recentOutlooks(100);
  const marineWarnings = recentMarineWarnings(100);
  const marineForecasts = recentMarineForecasts(100);
  const lightning = activeLightning();
  // 🛣️ Road closures (DESIGN #24): the active snapshot (~1,300
  // records) as a summary-first section like the other bulk kinds
  // (DESIGN #22), plus the closures lifted while the page was
  // open as lift notices inside the same 6-hour window the
  // evacuation lifts use.
  const roadClosures = activeRoadClosures();
  const liftedRoadClosures = recentLiftedRoadClosures().filter((v) => {
    const t = parseAnyTime(v.updatedAt)?.getTime() ?? null;
    return t !== null && nowMs - t <= ROAD_CLOSURE_LIFTED_WINDOW_MS && t - nowMs <= 60_000;
  });
  const roadClosureNewest = roadClosures.reduce<string | null>(
    (max, v) => (max === null || v.time > max ? v.time : max),
    null
  );
  // 🏔️ Sediment is one event per municipality; the dashboard
  // groups the active set by prefecture (cities joined), keeping
  // the newest headline per prefecture.
  const sedimentItems: AdvisoryItem[] = (() => {
    const byPref = new Map<string, typeof sediments>();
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

  // 🚨 EEW banner window: within 10 minutes of issue (60s future skew).
  const eewIssueMs = eew ? parseJstTime(eew.issueTime)?.getTime() ?? null : null;
  const showEew = eew !== null && eewIssueMs !== null && nowMs - eewIssueMs <= EEW_BANNER_WINDOW_MS && eewIssueMs - nowMs <= 60_000;
  const tsunamiMs = tsunami ? parseJstTime(tsunami.time)?.getTime() ?? null : null;
  // 🌊 Active tsunami banner window: 24 hours from the latest issue
  // (a forecast with no cancellation telegram must not linger).
  const showTsunami = tsunamiBannerVisible(tsunami, nowMs);
  const showTsunamiCancel =
    tsunami !== null && tsunami.cancelled && tsunamiMs !== null && nowMs - tsunamiMs <= TSUNAMI_CANCEL_BANNER_WINDOW_MS;
  const placeForecasts = showEew && eew ? eewLocalForecasts(eew, places) : [];

  // 🩺 Truthful connection state and data freshness for the status
  // line (判断記録 #21): the label follows the SSE phase and the
  // last successful contact, and 最終更新 is the store's data
  // horizon — together they separate a quiet day from a dead feed.
  const connState = a2sConnectionState(nowMs);
  const dataUpdatedDate = parseAnyTime(a2sDataUpdatedAt());
  // 🏞️ River coverage: records held here vs the hub's retained
  // count from the status. Below full coverage the alert list may
  // be incomplete, and the page says so.
  const riverTotal = status?.counts?.river ?? null;
  const riverApplied = riverRecordCount();
  const riverPartial = riverTotal !== null && riverTotal > 0 && riverApplied < riverTotal;
  // 🛣️ Road-closure coverage, the same comparison: records held
  // here vs the hub's retained count from the status. Below full
  // coverage the closure list may be incomplete, and the page
  // says so.
  const roadClosureTotal = status?.counts?.["road-closure"] ?? null;
  const roadClosureApplied = roadClosureRecordCount();
  const roadClosurePartial = roadClosureTotal !== null && roadClosureTotal > 0 && roadClosureApplied < roadClosureTotal;
  // 🌧️ Radar freshness, recomputed on every render from nowMs.
  const radarFresh = radarValidMs !== null ? radarFreshness(new Date(radarValidMs), nowMs) : null;

  return (
    <div className="dashboard">
      {showEew && eew ? (
        <section className={`banner ${eew.cancel ? "banner-cancel" : "banner-eew"}`} aria-live="polite">
          <div className="banner-head">
            <strong>{eewHeadline(eew)}</strong>
            <ScaleBadge scale={eew.estScale} size="lg" />
          </div>
          <p>
            {fmtDateTime(eew.originTime)}ごろ {eew.hypocenter} 深さ{depthLabel(eew.estDepthKm)}{" "}
            {eew.estMagnitude !== null ? `M${eew.estMagnitude}` : ""}
            {eew.isAssumption ? "（仮定震源要素）" : ""}
          </p>
          {/* 📳 Predicted LPGM class (plain 1–4 integer ladder, not
              the shindo scale) when the DMDSS route supplied it. */}
          {eewLgForecastLabel(eew) ? <p>{eewLgForecastLabel(eew)}</p> : null}
          {placeForecasts.length > 0 ? (
            <ul className="place-forecasts">
              {placeForecasts.map((f) => (
                <li key={f.place}>
                  {f.place}（{f.areaName}）: 予測震度 <ScaleBadge scale={f.scale} size="sm" />
                </li>
              ))}
            </ul>
          ) : null}
          {!eew.cancel ? (
            <>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>地域</th>
                    <th>予測震度</th>
                    <th>到達予想</th>
                  </tr>
                </thead>
                <tbody>
                  {[...eew.areas]
                    .sort((a, b) => b.scale - a.scale)
                    .slice(0, 8)
                    .map((a) => (
                      <tr key={a.name}>
                        <td>{a.name}</td>
                        <td>
                          {scaleLabel(a.scale)}
                          {a.scaleTo === 99 ? "以上" : ""}
                        </td>
                        <td>{a.arrival ?? "―"}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
              <CanvasSlot
                key={`eew-${eew.key}-${eew.serial ?? 0}`}
                build={async () => {
                  const result = await buildEewFillCanvas(eew, eewHeadline(eew));
                  return result ? result.canvas : null;
                }}
              />
            </>
          ) : null}
        </section>
      ) : null}

      {showTsunami && tsunami ? (
        <section className="banner banner-tsunami" aria-live="polite">
          <div className="banner-head">
            <strong>{tsunamiGradeLabel(tsunami.grade, tsunami.areas) ?? "津波情報"}</strong>
            <span>{fmtDateTime(tsunami.time)}発表</span>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>区域</th>
                <th>種別</th>
                <th>予想高さ</th>
                <th>到達予想</th>
              </tr>
            </thead>
            <tbody>
              {tsunami.areas
                .filter((a) => !a.cancelled)
                .map((a) => (
                  <tr key={a.name}>
                    <td>{a.name}</td>
                    <td>{GRADE_LABELS[a.grade] ?? "―"}</td>
                    <td>{a.maxHeight ?? "―"}</td>
                    <td>{a.arrival ?? "―"}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          {/* 🌊 Observed heights (VTSE51/52, merged into this event
              by the hub): station, height label, time, coastal or
              offshore. */}
          {tsunami.observations.length > 0 ? (
            <>
              <h3>津波の観測値</h3>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>観測地点</th>
                    <th>高さ</th>
                    <th>観測時刻</th>
                    <th>区分</th>
                  </tr>
                </thead>
                <tbody>
                  {tsunami.observations.map((o) => (
                    <tr key={`${o.station}-${o.observedAt}`}>
                      <td>{o.station}</td>
                      <td>{o.heightLabel || "―"}</td>
                      <td>{o.observedAt || "―"}</td>
                      <td>{o.offshore ? "沖合" : "沿岸"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : null}
          <CanvasSlot
            key={`tsunami-${tsunami.time}-${tsunami.grade}`}
            build={() => buildTsunamiCoastCanvas(tsunami)}
          />
        </section>
      ) : null}
      {showTsunamiCancel ? (
        <section className="banner banner-cancel" aria-live="polite">
          <strong>津波警報・注意報は解除されました</strong>
          <span>（{fmtDateTime(tsunami?.time)}発表分）</span>
        </section>
      ) : null}

      {evacuations.length > 0 || liftedEvacuations.length > 0 ? (
        <section className="card" aria-live="polite">
          <h2>避難情報</h2>
          {evacuations.map((v) => {
            const districts = evacuationDistrictLines(v);
            const rest = v.districts.length - districts.length;
            return (
              <div key={v.key} className="advisory-block">
                <h3>
                  <span className="kind-chip" style={{ background: evacuationColor(v) }} aria-hidden="true" />
                  {evacuationTitle(v)}
                </h3>
                {/* ⚠️ Non-official (fallback-route) data must never
                    read as an official order: the bot marks it in
                    the embed, the web marks it here. */}
                {!v.official ? (
                  <p className="evac-unofficial">
                    ⚠️ 非公式ソース（Yahoo!天気・災害）: この情報は公式ポータル由来ではありません。避難の判断は自治体・都道府県の公式発表を確認してください
                  </p>
                ) : null}
                <p className="muted">
                  {[
                    v.maxLevel !== null ? evacuationLevelLabel(v.maxLevel) : null,
                    v.headline || null,
                    v.announcedAt ? `${v.announcedAt}発表` : null,
                    v.totalHouseholds !== null ? `対象 ${v.totalHouseholds.toLocaleString("ja-JP")}世帯` : null,
                    v.totalPeople !== null ? `${v.totalPeople.toLocaleString("ja-JP")}人` : null,
                  ]
                    .filter(Boolean)
                    .join(" ／ ")}
                </p>
                {districts.length > 0 ? (
                  <p>
                    対象地区（{v.districts.length}地区）: {districts.join("、")}
                    {rest > 0 ? ` ほか${rest}地区` : ""}
                  </p>
                ) : null}
                {v.sourceUrl ? (
                  <p className="muted">
                    出典:{" "}
                    <a href={v.sourceUrl} target="_blank" rel="noreferrer">
                      {evacuationSourceLabel(v)}
                    </a>
                    ｜A.A.S 編集電文
                  </p>
                ) : null}
              </div>
            );
          })}
          {liftedEvacuations.map((v) => (
            <p key={v.key} className="muted">
              {evacuationTitle(v)}（{fmtDateTime(v.announcedAt ?? v.time)}発表分）
            </p>
          ))}
        </section>
      ) : null}

      <section className="card">
        <h2>最新の地震</h2>
        {latest ? (
          <>
            <p className="quake-summary">
              {/* 📌 Observation-less events (maxScale < 0) get no badge —
                  the 「震度観測なし」 wording stands in its place
                  (showScaleBadge / maxScaleText, 判断記録 #10). */}
              {showScaleBadge(latest.maxScale) ? (
                <ScaleBadge scale={latest.maxScale} size="lg" />
              ) : (
                maxScaleText(latest.maxScale)
              )}{" "}
              {fmtDateTime(latest.time)}ごろ {latest.hypocenter}{" "}
              {latest.magnitude !== null ? `M${latest.magnitude}` : ""} 深さ{depthLabel(latest.depthKm)}
            </p>
            <p className="muted">
              {/* 🏷️ Report-kind label first (Bot canon — 共通仕様
                  §3.3), then the tsunami outlook. */}
              {quakeKindLabel(latest)} ／ {tsunamiKindLabel(latest.tsunamiKind, latest.foreign)}
              {latest.maxPoint ? ` ／ 最大震度観測: ${latest.maxPoint.addr}（震度${scaleLabel(latest.maxPoint.scale)}）ほか${latest.maxPoint.count}地点` : ""}
              {latest.lg ? ` ／ ${quakeLgSummary(latest.lg)}` : ""}
            </p>
            {places.length > 0 ? (
              <ul className="place-forecasts">
                {places.map((p) => {
                  const measured = localMeasuredScale(latest, p);
                  return (
                    <li key={p.name}>
                      {p.name}: {measured !== null ? <>実測震度 <ScaleBadge scale={measured} size="sm" /></> : "実測震度 ―（観測点なし）"}
                    </li>
                  );
                })}
              </ul>
            ) : null}
            <CanvasSlot
              key={`report-${latest.id}-${latest.points.length}`}
              build={async () => {
                const { points } = await loadAndResolveQuakePoints(latest);
                return buildIntensityReportCanvas(points, latest, { places });
              }}
            />
            {/* 📋 The marker map is not repeated here (DESIGN #28):
                the detail page shows it next to this report map
                and the full intensity tables. */}
            <p>
              <Link href={`/quake?id=${encodeURIComponent(latest.id)}`}>この地震の詳細</Link> ／ <Link href="/quakes">地震一覧</Link>
            </p>
            <ul className="quake-list">
              {quakes.slice(1, 6).map((q) => (
                <li key={q.id}>
                  <Link href={`/quake?id=${encodeURIComponent(q.id)}`}>
                    {showScaleBadge(q.maxScale) ? <ScaleBadge scale={q.maxScale} size="sm" /> : maxScaleText(q.maxScale)}{" "}
                    {fmtDateTime(q.time)} {q.hypocenter}
                    {q.magnitude !== null ? ` M${q.magnitude}` : ""}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : a2sFailed ? (
          <FetchError message="地震情報を取得できませんでした。" onRetry={() => refreshRef.current()} />
        ) : a2sLoaded ? (
          <p className="muted">現在、表示できる地震情報はありません。</p>
        ) : (
          <p className="muted">地震情報を取得しています…</p>
        )}
      </section>

      <section className="card">
        <h2>登録地点</h2>
        {places.length === 0 ? (
          <p className="muted">地点を登録すると、その場所の実測震度と EEW 予測震度を表示します（この端末にのみ保存されます）。</p>
        ) : (
          <ul className="place-list">
            {places.map((p, i) => (
              <li key={`${p.name}-${i}`}>
                <span>
                  {p.name}
                  {p.pref ? `（${p.pref}${p.city}）` : ""}
                </span>
                <span className="place-actions">
                  <button type="button" onClick={() => setWeatherPoint({ name: p.name, lat: p.lat, lon: p.lon })}>
                    天気・レーダー
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePlaces(places.filter((_, j) => j !== i))}
                  >
                    削除
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="place-form">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="地名・住所で検索（例: 高崎駅）"
            aria-label="地点検索"
          />
          <button type="button" onClick={() => void onAddPlace()}>
            追加
          </button>
          <button type="button" onClick={onUseCurrentLocation}>
            現在地を使う
          </button>
        </div>
        {placeMsg ? <p className="muted">{placeMsg}</p> : null}
      </section>

      <section className="card">
        <h2>天気（{weatherPoint.name}）</h2>
        {forecast ? (
          <>
            <p className="weather-current">
              <span className="weather-emoji">{WMO_EMOJI[forecast.current.code ?? -1] ?? ""}</span>
              {WMO_WEATHER[forecast.current.code ?? -1] ?? "―"} {formatTemp(forecast.current.temp)} 風速
              {formatRound(forecast.current.windSpeed)}m/s 降水{formatRound(forecast.current.precip)}mm
            </p>
            <div className="weather-hours">
              {forecast.hours.slice(0, 24).map((h) => (
                <div className="weather-hour" key={h.time}>
                  <span>{fmtHour(h.time)}</span>
                  <span>{WMO_EMOJI[h.code ?? -1] ?? ""}</span>
                  <span>{formatTemp(h.temp)}</span>
                  <span className="muted">{h.pop !== null ? `${h.pop}%` : "―"}</span>
                </div>
              ))}
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>日付</th>
                  <th>天気</th>
                  <th>最高</th>
                  <th>最低</th>
                  <th>降水確率</th>
                </tr>
              </thead>
              <tbody>
                {forecast.days.map((d) => {
                  const dt = parseJstTime(d.date);
                  return (
                    <tr key={d.date}>
                      <td>{dt ? `${dt.getMonth() + 1}/${dt.getDate()}` : d.date}</td>
                      <td>
                        {WMO_EMOJI[d.code ?? -1] ?? ""} {WMO_WEATHER[d.code ?? -1] ?? "―"}
                      </td>
                      <td>{formatTemp(d.tMax)}</td>
                      <td>{formatTemp(d.tMin)}</td>
                      <td>{d.popMax !== null ? `${d.popMax}%` : "―"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="muted">
              {FORECAST_MODEL_NOTE}
              {forecastFetchedAt !== null ? `（${fmtTimeJst(new Date(forecastFetchedAt))} 取得）` : ""}
            </p>
          </>
        ) : weatherError ? (
          <p className="muted">
            天気を取得できませんでした。{" "}
            <button type="button" onClick={() => setWeatherRetry((n) => n + 1)}>
              再試行
            </button>
          </p>
        ) : (
          <p className="muted">天気を取得しています…</p>
        )}
      </section>

      <section className="card">
        <h2>雨雲レーダー（{weatherPoint.name}）</h2>
        <canvas ref={radarRef} className="radar-canvas" />
        {radarFailed ? (
          <p className="muted">レーダー情報を取得できませんでした</p>
        ) : radarFresh ? (
          <p className="muted">
            {radarFresh.text}
            {radarFresh.stale ? "（古い可能性があります）" : ""}
          </p>
        ) : null}
      </section>

      {warnings.length > 0 ? (
        <section className="card">
          <h2>気象警報・注意報</h2>
          {warningsStale ? (
            <p className="muted">警報・注意報は、気象庁の新しい防災気象情報への移行作業中のため表示を停止しています</p>
          ) : (
            warnings.map((w) => (
            <div key={w.key} className="warning-block">
              <h3>
                {w.prefName} {w.areaName}
              </h3>
              {issuedMeta(w.reportDatetime) ? (
                <p className="muted">{issuedMeta(w.reportDatetime)}</p>
              ) : null}
              <p className="muted">{w.headline}</p>
              <ul className="warning-items">
                {w.warnings.map((item) => (
                  <li key={item.code} className={item.status.includes("解除") ? "muted" : undefined}>
                    {item.name}（{item.status}）
                  </li>
                ))}
              </ul>
            </div>
            ))
          )}
        </section>
      ) : null}

      {typhoons.length > 0 ? (
        <section className="card">
          <h2>台風情報</h2>
          {typhoons.map((t) => (
            <div key={t.key} className="typhoon-block">
              <h3>
                台風第{t.number ?? "―"}号（{t.name}）
              </h3>
              {t.lines.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          ))}
        </section>
      ) : null}

      <AdvisorySection title="停電情報" items={powerOutages.map(powerOutageItem)} limit={10} />
      <AdvisorySection title="通信障害情報" items={telecomOutages.map(telecomOutageItem)} limit={10} />
      <AdvisorySection title="地震関連の臨時・解説情報" items={quakeAdvisories.map(quakeAdvisoryItem)} />
      <AdvisorySection title="指定河川洪水予報" items={floods.map(floodAdvisoryItem)} />
      <AdvisorySection title="土砂災害警戒情報" items={sedimentItems} />
      <AdvisorySection title="竜巻注意情報" items={tornadoes.map(tornadoAdvisoryItem)} />
      <AdvisorySection title="記録的短時間大雨情報" items={recordRains.map(recordRainAdvisoryItem)} />
      <AdvisorySection title="顕著な大雨に関する情報" items={linearRains.map(linearRainAdvisoryItem)} />
      <AdvisorySection title="気象情報" items={weatherInfos.map(weatherInfoItem)} />
      <AdvisorySection
        title="天気予報"
        items={forecasts.map(forecastItem)}
        limit={5}
        updatedAt={forecasts[0]?.reportDatetime ?? null}
      />
      <AdvisorySection
        title="見通し情報"
        items={outlooks.map(outlookItem)}
        limit={5}
        updatedAt={outlooks[0]?.reportDatetime ?? null}
      />
      <AdvisorySection
        title="海上警報"
        items={marineWarnings.map(marineWarningItem)}
        limit={5}
        updatedAt={marineWarnings[0]?.reportDatetime ?? null}
      />
      <AdvisorySection
        title="海上予報"
        items={marineForecasts.map(marineForecastItem)}
        limit={5}
        updatedAt={marineForecasts[0]?.reportDatetime ?? null}
      />
      <AdvisorySection title="雷活動度" items={lightning.map(lightningItem)} limit={10} />
      <AdvisorySection title="火山情報" items={volcanoes.map(volcanoAdvisoryItem)} />
      <AdvisorySection title="熱中症警戒アラート" items={heatAlerts.map(heatAdvisoryItem)} />
      <AdvisorySection title="河川の状態（氾濫注意水位超過）" items={rivers.map(riverAdvisoryItem)} />
      <AdvisorySection title="ダム放流" items={dams.map(damAdvisoryItem)} limit={10} />
      {riverPartial ? (
        <p className="muted">
          河川データは取得途中です（{riverApplied.toLocaleString("ja-JP")} / {riverTotal.toLocaleString("ja-JP")}{" "}
          観測点）。氾濫注意を超えた観測点がまだ表示されていない場合があります。
        </p>
      ) : null}
      <AdvisorySection
        title="道路規制情報"
        items={roadClosures.map(roadClosureItem)}
        limit={10}
        updatedAt={roadClosureNewest}
      />
      {roadClosurePartial ? (
        <p className="muted">
          道路規制情報は取得途中です（{roadClosureApplied.toLocaleString("ja-JP")} /{" "}
          {roadClosureTotal.toLocaleString("ja-JP")} 件）。まだ表示されていない規制がある場合があります。
        </p>
      ) : null}
      <AdvisorySection title="道路規制情報（解除）" items={liftedRoadClosures.map(roadClosureItem)} limit={10} />
      <TideSection />
      <FdmaSection />

      <p className="status-line muted">
        {connState === "connected"
          ? status?.eewDelivery
            ? "A.A.S: 接続中（EEW配信あり）"
            : "A.A.S: 接続中"
          : connState === "reconnecting"
            ? "A.A.S: 再接続中…"
            : "A.A.S: 接続できません"}
        {dataUpdatedDate
          ? ` ｜ 最終更新 ${fmtTimeJst(dataUpdatedDate)}（日本時間）${connState !== "connected" ? "（更新が止まっています）" : ""}`
          : ""}
      </p>
      {/* 📌 The 出典 line lives in the site footer (app/layout.tsx);
          it used to be rendered here too, doubling it on this page. */}
    </div>
  );
}
