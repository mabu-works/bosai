"use client";

/* bosai — per-kind detail page body (/[kind], DESIGN #27).
   Same live store, same accessors, same item mappers and the
   same section components as the dashboard, narrowed to one
   kind: the detail page presents exactly the view the top page
   presents for that kind. Kinds the dashboard only shows while
   active (EEW / tsunami banners, warnings, typhoons) show the
   dashboard's own empty wording here instead of vanishing, and
   a failed load reads as a failure with a retry, never as an
   endless loading state （判断記録 #21). */

import { useEffect, useRef, useState } from "react";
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
  recentFdmaReports,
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
} from "@/lib/a2s";
import {
  damAdvisoryItem,
  eewLgForecastLabel,
  evacuationColor,
  evacuationDistrictLines,
  evacuationLevelLabel,
  evacuationSourceLabel,
  evacuationTitle,
  floodAdvisoryItem,
  heatAdvisoryItem,
  issuedMeta,
  lightningItem,
  linearRainAdvisoryItem,
  marineForecastItem,
  marineWarningItem,
  outlookItem,
  powerOutageItem,
  quakeAdvisoryItem,
  recordRainAdvisoryItem,
  riverAdvisoryItem,
  roadClosureItem,
  sedimentAdvisoryItem,
  telecomOutageItem,
  tornadoAdvisoryItem,
  volcanoAdvisoryItem,
  weatherInfoItem,
  type AdvisoryItem,
} from "@/lib/kind-labels";
import {
  EEW_BANNER_WINDOW_MS,
  EVACUATION_LIFTED_WINDOW_MS,
  GRADE_LABELS,
  REFRESH_MS,
  ROAD_CLOSURE_LIFTED_WINDOW_MS,
  TSUNAMI_CANCEL_BANNER_WINDOW_MS,
  depthLabel,
  fmtTimeJst,
  parseAnyTime,
  parseJstTime,
  scaleLabel,
  tsunamiBannerVisible,
  tsunamiGradeLabel,
  warningsAreStale,
} from "@/lib/core";
import { buildEewFillCanvas, buildTsunamiCoastCanvas } from "@/lib/map-render";
import { eewLocalForecasts, loadPlaces, type Place } from "@/lib/places";
import { KIND_LABELS } from "@/lib/kind-labels";
import CanvasSlot from "./CanvasSlot";
import FetchError from "./FetchError";
import ScaleBadge from "./ScaleBadge";
import { AdvisorySection, FdmaSection, TideSection, eewHeadline, fmtDateTime } from "./KindSections";

export default function KindDetail({ slug }: { slug: string }) {
  const [, setTick] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [status, setStatus] = useState<A2sStatus | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [a2sFailed, setA2sFailed] = useState(false);
  const [a2sLoaded, setA2sLoaded] = useState(false);
  const refreshRef = useRef<() => void>(() => {});

  // 📡 Live store: stream + periodic REST recovery + status
  // (the dashboard's bootstrap, unchanged).
  useEffect(() => {
    setA2sOnChange(() => setTick((t) => t + 1));
    startA2sStream();
    const refresh = () => {
      void refreshA2sEvents().then((ok) => {
        setA2sFailed(!ok);
        if (ok) setA2sLoaded(true);
      });
      void refreshA2sWaterEvents();
      void refreshA2sRoadClosureEvents();
      void fetchA2sStatus()
        .then((s) => {
          if (s) setStatus(s);
        })
        .catch(() => {});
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

  useEffect(() => {
    setPlaces(loadPlaces());
  }, []);

  const label = KIND_LABELS[slug] ?? slug;
  const emptyState = a2sFailed ? (
    <FetchError message={`${label}を取得できませんでした。`} onRetry={() => refreshRef.current()} />
  ) : a2sLoaded ? (
    <section className="card">
      <p className="muted">現在、表示できる{label}はありません。</p>
    </section>
  ) : (
    <section className="card">
      <p className="muted">{label}を取得しています…</p>
    </section>
  );

  const connState = a2sConnectionState(nowMs);
  const dataUpdatedDate = parseAnyTime(a2sDataUpdatedAt());
  const statusLine = (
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
  );

  let body: React.ReactNode = null;

  if (slug === "eew") {
    const eew = currentEew();
    const eewIssueMs = eew ? parseJstTime(eew.issueTime)?.getTime() ?? null : null;
    const showEew = eew !== null && eewIssueMs !== null && nowMs - eewIssueMs <= EEW_BANNER_WINDOW_MS && eewIssueMs - nowMs <= 60_000;
    const placeForecasts = showEew && eew ? eewLocalForecasts(eew, places) : [];
    body =
      showEew && eew ? (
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
      ) : (
        emptyState
      );
  } else if (slug === "tsunami") {
    const tsunami = currentTsunami();
    const tsunamiMs = tsunami ? parseJstTime(tsunami.time)?.getTime() ?? null : null;
    const showTsunami = tsunamiBannerVisible(tsunami, nowMs);
    const showTsunamiCancel =
      tsunami !== null && tsunami.cancelled && tsunamiMs !== null && nowMs - tsunamiMs <= TSUNAMI_CANCEL_BANNER_WINDOW_MS;
    body =
      showTsunami && tsunami ? (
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
          <CanvasSlot key={`tsunami-${tsunami.time}-${tsunami.grade}`} build={() => buildTsunamiCoastCanvas(tsunami)} />
        </section>
      ) : showTsunamiCancel ? (
        <section className="banner banner-cancel" aria-live="polite">
          <strong>津波警報・注意報は解除されました</strong>
          <span>（{fmtDateTime(tsunami?.time)}発表分）</span>
        </section>
      ) : (
        emptyState
      );
  } else if (slug === "evacuation") {
    const evacuations = activeEvacuations();
    const liftedEvacuations = recentLiftedEvacuations().filter((v) => {
      const t = parseJstTime(v.announcedAt ?? v.time)?.getTime() ?? null;
      return t !== null && nowMs - t <= EVACUATION_LIFTED_WINDOW_MS && t - nowMs <= 60_000;
    });
    body =
      evacuations.length > 0 || liftedEvacuations.length > 0 ? (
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
      ) : (
        emptyState
      );
  } else if (slug === "warning") {
    const warnings = activeWarnings();
    const warningsStale = warningsAreStale(warnings, nowMs);
    body =
      warnings.length > 0 ? (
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
                {issuedMeta(w.reportDatetime) ? <p className="muted">{issuedMeta(w.reportDatetime)}</p> : null}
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
      ) : (
        emptyState
      );
  } else if (slug === "typhoon") {
    const typhoons = activeTyphoons();
    body =
      typhoons.length > 0 ? (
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
      ) : (
        emptyState
      );
  } else if (slug === "tide") {
    body = tideStations().length > 0 ? <TideSection /> : emptyState;
  } else if (slug === "fdma-report") {
    body = recentFdmaReports(3).length > 0 ? <FdmaSection /> : emptyState;
  } else {
    // 📋 The generic advisory kinds: the dashboard's own section
    // titles, item mappers, limits and updatedAt, per kind.
    const outlooks = slug === "outlook" ? recentOutlooks(100) : [];
    const marineWarnings = slug === "marine-warning" ? recentMarineWarnings(100) : [];
    const marineForecasts = slug === "marine-forecast" ? recentMarineForecasts(100) : [];
    const roadClosures = slug === "road-closure" ? activeRoadClosures() : [];
    const liftedRoadClosures =
      slug === "road-closure"
        ? recentLiftedRoadClosures().filter((v) => {
            const t = parseAnyTime(v.updatedAt)?.getTime() ?? null;
            return t !== null && nowMs - t <= ROAD_CLOSURE_LIFTED_WINDOW_MS && t - nowMs <= 60_000;
          })
        : [];
    const sedimentItems: AdvisoryItem[] = (() => {
      if (slug !== "sediment") return [];
      const sediments = activeSediments();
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

    const sections: Record<string, { title: string; items: AdvisoryItem[]; limit?: number; updatedAt?: string | null }> = {
      "power-outage": { title: "停電情報", items: activePowerOutages().map(powerOutageItem), limit: 20 },
      "telecom-outage": { title: "通信障害情報", items: activeTelecomOutages().map(telecomOutageItem), limit: 20 },
      "quake-advisory": { title: "地震関連の臨時・解説情報", items: recentQuakeAdvisories(5).map(quakeAdvisoryItem) },
      flood: { title: "指定河川洪水予報", items: activeFloods().map(floodAdvisoryItem) },
      sediment: { title: "土砂災害警戒情報", items: sedimentItems },
      tornado: { title: "竜巻注意情報", items: recentTornadoes(5).map(tornadoAdvisoryItem) },
      "record-rain": { title: "記録的短時間大雨情報", items: recentRecordRains(5).map(recordRainAdvisoryItem) },
      "linear-rain": { title: "顕著な大雨に関する情報", items: recentLinearRains(5).map(linearRainAdvisoryItem) },
      "weather-info": { title: "気象情報", items: recentWeatherInfos(5).map(weatherInfoItem) },
      outlook: { title: "見通し情報", items: outlooks.map(outlookItem), limit: 5, updatedAt: outlooks[0]?.reportDatetime ?? null },
      "marine-warning": {
        title: "海上警報",
        items: marineWarnings.map(marineWarningItem),
        limit: 5,
        updatedAt: marineWarnings[0]?.reportDatetime ?? null,
      },
      "marine-forecast": {
        title: "海上予報",
        items: marineForecasts.map(marineForecastItem),
        limit: 5,
        updatedAt: marineForecasts[0]?.reportDatetime ?? null,
      },
      lightning: { title: "雷活動度", items: activeLightning().map(lightningItem), limit: 20 },
      volcano: { title: "火山情報", items: recentVolcanoes(5).map(volcanoAdvisoryItem) },
      heat: { title: "熱中症警戒アラート", items: activeHeatAlerts().map(heatAdvisoryItem) },
      river: { title: "河川の状態（氾濫注意水位超過）", items: riverAlerts().map(riverAdvisoryItem) },
      dam: { title: "ダム放流", items: dischargingDams().map(damAdvisoryItem), limit: 20 },
      "road-closure": {
        title: "道路規制情報",
        items: roadClosures.map(roadClosureItem),
        limit: 20,
        updatedAt: roadClosures.reduce<string | null>((max, v) => (max === null || v.time > max ? v.time : max), null),
      },
    };
    const section = sections[slug];
    if (section) {
      const riverPartial =
        slug === "river" &&
        status?.counts?.river != null &&
        status.counts.river > 0 &&
        riverRecordCount() < status.counts.river;
      const roadPartial =
        slug === "road-closure" &&
        status?.counts?.["road-closure"] != null &&
        status.counts["road-closure"] > 0 &&
        roadClosureRecordCount() < status.counts["road-closure"];
      body =
        section.items.length > 0 || liftedRoadClosures.length > 0 ? (
          <>
            <AdvisorySection title={section.title} items={section.items} limit={section.limit} updatedAt={section.updatedAt} />
            {riverPartial ? (
              <p className="muted">
                河川データは取得途中です（{riverRecordCount().toLocaleString("ja-JP")} /{" "}
                {(status?.counts?.river ?? 0).toLocaleString("ja-JP")} 観測点）。氾濫注意を超えた観測点がまだ表示されていない場合があります。
              </p>
            ) : null}
            {roadPartial ? (
              <p className="muted">
                道路規制情報は取得途中です（{roadClosureRecordCount().toLocaleString("ja-JP")} /{" "}
                {(status?.counts?.["road-closure"] ?? 0).toLocaleString("ja-JP")} 件）。まだ表示されていない規制がある場合があります。
              </p>
            ) : null}
            {slug === "road-closure" ? (
              <AdvisorySection title="道路規制情報（解除）" items={liftedRoadClosures.map(roadClosureItem)} limit={20} />
            ) : null}
          </>
        ) : (
          emptyState
        );
    }
  }

  return (
    <div className="dashboard">
      {body}
      {statusLine}
    </div>
  );
}
