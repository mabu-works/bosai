"use client";

/* bosai — ForecastCompare: the multi-source forecast table
   (天気予報くらべ). Each source is fetched independently and
   lands progressively; a failed source marks only its own
   column, and a model that publishes no precipitation
   probability (the JMA model) shows a dash rather than a
   borrowed number. Results are cached in sessionStorage for
   30 minutes so re-visits do not hammer Open-Meteo's free tier. */

import { useEffect, useRef, useState } from "react";
import FetchError from "@/components/FetchError";
import { fmtTimeJst, WMO_WEATHER } from "@/lib/core";
import {
  COMPARE_CACHE_KEY,
  COMPARE_MODEL_IDS,
  COMPARE_MODEL_LABELS,
  FORECAST_CAPITALS,
  fetchCompareData,
  parseCompareCache,
  popLabel,
  serializeCompareCache,
  tempRangeLabel,
  type CompareData,
  type CompareModelId,
} from "@/lib/forecast-compare";

type SourceKey = "jma" | CompareModelId;
const SOURCE_KEYS: SourceKey[] = ["jma", ...COMPARE_MODEL_IDS];

const DAY_FORMAT = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  month: "numeric",
  day: "numeric",
  weekday: "short",
});

function dayLabel(dayIndex: number, nowMs: number): string {
  return DAY_FORMAT.format(new Date(nowMs + dayIndex * 86_400_000));
}

export default function ForecastCompare() {
  const [data, setData] = useState<CompareData | null>(null);
  const [landed, setLanded] = useState<ReadonlySet<SourceKey>>(new Set());
  const [settled, setSettled] = useState(false);
  const [day, setDay] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const runRef = useRef(0);

  useEffect(() => {
    const run = ++runRef.current;
    setSettled(false);
    setLanded(new Set());
    // 💾 A fresh cache entry renders instantly and skips the
    // network entirely (retries bypass it on purpose).
    if (attempt === 0) {
      try {
        const cached = parseCompareCache(sessionStorage.getItem(COMPARE_CACHE_KEY), Date.now());
        if (cached) {
          setData(cached);
          setLanded(new Set(SOURCE_KEYS));
          setSettled(true);
          return;
        }
      } catch {
        // 📌 Storage unavailable (private mode etc.): fetch live.
      }
    }
    setData(null);
    void (async () => {
      const result = await fetchCompareData((partial, source) => {
        if (runRef.current !== run) return;
        setData({ ...partial });
        setLanded((prev) => new Set(prev).add(source));
      });
      if (runRef.current !== run) return;
      setData(result);
      setSettled(true);
      try {
        sessionStorage.setItem(COMPARE_CACHE_KEY, serializeCompareCache(result));
      } catch {
        // 📌 Caching is best-effort only.
      }
    })();
    return () => {
      runRef.current++;
    };
  }, [attempt]);

  const anyOk = data !== null && SOURCE_KEYS.some((k) => data.sourceOk[k]);
  if (data === null) return <p className="muted">読み込み中…</p>;
  if (settled && !anyOk) {
    return (
      <FetchError
        message="天気予報を取得できませんでした。"
        onRetry={() => setAttempt((a) => a + 1)}
      />
    );
  }

  const sourceStatus = (key: SourceKey): string => {
    if (data.sourceOk[key]) return "";
    return landed.has(key) || settled ? "（取得できませんでした）" : "（取得中）";
  };
  const cellDash = (key: SourceKey): string => (landed.has(key) || settled ? "―" : "取得中…");

  const nowMs = Date.now();
  const rows: React.ReactNode[] = [];
  let region = "";
  FORECAST_CAPITALS.forEach((cap, i) => {
    if (cap.region !== region) {
      region = cap.region;
      rows.push(
        <tr key={`region-${region}`} className="region-row">
          <td colSpan={5}>{region}</td>
        </tr>
      );
    }
    const jmaDay = data.jma[i]?.[day];
    rows.push(
      <tr key={cap.city}>
        <td>{cap.city}</td>
        <td>
          {jmaDay ? (
            <>
              {jmaDay.weather ?? "―"}
              <span className="cell-sub">{tempRangeLabel(jmaDay.tMin, jmaDay.tMax)}</span>
              <span className="cell-sub">
                {jmaDay.popMax === null ? "降水確率 ―" : `降水確率（最大）${Math.round(jmaDay.popMax)}%`}
              </span>
            </>
          ) : (
            cellDash("jma")
          )}
        </td>
        {COMPARE_MODEL_IDS.map((model) => {
          const modelDay = data.models[model][i]?.[day];
          return (
            <td key={model}>
              {modelDay ? (
                <>
                  {modelDay.code !== null ? (WMO_WEATHER[modelDay.code] ?? "―") : "―"}
                  <span className="cell-sub">{tempRangeLabel(modelDay.tMin, modelDay.tMax)}</span>
                  <span className="cell-sub">{popLabel(modelDay.popMax)}</span>
                </>
              ) : (
                cellDash(model)
              )}
            </td>
          );
        })}
      </tr>
    );
  });

  const reportDate = data.jmaReportDatetime ? new Date(data.jmaReportDatetime) : null;
  return (
    <div>
      <div className="table-tools">
        {[0, 1].map((d) => (
          <button key={d} type="button" aria-pressed={day === d} onClick={() => setDay(d)}>
            {d === 0 ? "今日" : "明日"} {dayLabel(d, nowMs)}
          </button>
        ))}
        <span className="muted">取得: {fmtTimeJst(new Date(data.fetchedAt))}（日本時間）</span>
      </div>
      <div className="table-scroll">
        <table className="data-table forecast-table">
          <thead>
            <tr>
              <th>地点</th>
              <th>気象庁（公式）{sourceStatus("jma")}</th>
              {COMPARE_MODEL_IDS.map((model) => (
                <th key={model}>
                  {COMPARE_MODEL_LABELS[model]}
                  {sourceStatus(model)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{rows}</tbody>
        </table>
      </div>
      <p className="muted">
        出典: 気象庁（府県天気予報{reportDate ? `、${fmtTimeJst(reportDate)}発表` : ""}）/ Open-Meteo（ECMWF
        IFS・GFS（NOAA）・気象庁 MSM/GSM モデル）
      </p>
      <p className="muted">
        気温は最低/最高の順です。気象庁モデルは降水確率を公開していないため「降水確率 ―」と表示しています（他の情報源の値で埋めることはしません）。
      </p>
    </div>
  );
}
