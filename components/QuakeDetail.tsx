"use client";

/* bosai — quake detail: fetch the merged quake list, pick the record by
   id, and show its summary, intensity tables (by prefecture from area
   points, and the station list) and the report/marker maps. */

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchA2sQuakes, QUAKE_LIST_LIMIT, type MergedQuake } from "@/lib/a2s";
import { quakeAttributionLine } from "@/lib/attribution";
import { quakeKindLabel, tsunamiKindLabel, coordLabel, depthLabel, maxScaleText, parseJstTime, fmtTime, scaleLabel, showScaleBadge } from "@/lib/core";
import { loadAndResolveQuakePoints } from "@/lib/map-data";
import { buildIntensityMarkerCanvas, buildIntensityReportCanvas } from "@/lib/map-render";
import CanvasSlot from "./CanvasSlot";
import FetchError from "./FetchError";
import ScaleBadge from "./ScaleBadge";

function fmtDateTime(s: string): string {
  const d = parseJstTime(s);
  return d ? fmtTime(d) : s;
}

export default function QuakeDetail({ quakeId }: { quakeId: string | null }) {
  const [record, setRecord] = useState<MergedQuake | null>(null);
  const [state, setState] = useState<"loading" | "found" | "missing" | "error">("loading");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!quakeId) {
      setState("missing");
      return;
    }
    setState("loading");
    void fetchA2sQuakes(undefined, QUAKE_LIST_LIMIT)
      .then((list) => {
        if (cancelled) return;
        const found = list.find((q) => q.id === quakeId || q.ids.includes(quakeId)) ?? null;
        setRecord(found);
        setState(found ? "found" : "missing");
      })
      .catch(() => {
        // 📌 fetchA2sQuakes throws on failure; without this the page
        // sat on 「読み込み中…」 forever (判断記録 #21).
        if (!cancelled) setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [quakeId, retry]);

  if (state === "loading") return <p className="muted">読み込み中…</p>;
  if (state === "error") {
    return (
      <div>
        <FetchError message="地震情報を取得できませんでした。" onRetry={() => setRetry((n) => n + 1)} />
        <p>
          <Link href="/quakes">地震一覧へ</Link>
        </p>
      </div>
    );
  }
  if (state === "missing" || !record) {
    return (
      <div>
        {/* 📌 The fetch covers the newest QUAKE_LIST_LIMIT records,
            not the whole retention: name both real reasons instead
            of blaming the 72 hours alone (判断記録 #21). */}
        <p>指定された地震が見つかりませんでした（A.A.S の保持期間を過ぎた地震、または直近の取得範囲に含まれない地震は表示できません）。</p>
        <p>
          <Link href="/quakes">地震一覧へ</Link>
        </p>
      </div>
    );
  }

  // 📊 Prefecture summary from area points; station list from measured
  // points, strongest first.
  const prefRows = record.points
    .filter((p) => p.isArea)
    .map((p) => ({ name: p.pref, scale: p.scale }))
    .sort((a, b) => b.scale - a.scale);
  const stationRows = record.points
    .filter((p) => !p.isArea)
    .sort((a, b) => b.scale - a.scale);

  return (
    <div>
      <h1>
        {fmtDateTime(record.time)}ごろ {record.hypocenter}の地震
      </h1>
      <p className="quake-summary">
        {/* 📌 Observation-less events (maxScale < 0) get no badge: the
            badge would read 「不明」 while the summary says
            「震度観測なし」. The rule lives in showScaleBadge and the
            wording in maxScaleText (shared with dashboard / list). */}
        {showScaleBadge(record.maxScale) ? (
          <>
            <ScaleBadge scale={record.maxScale} size="lg" />{" "}
          </>
        ) : null}
        {maxScaleText(record.maxScale)} ／ {record.magnitude !== null ? `M${record.magnitude}` : "M―"} ／ 深さ
        {depthLabel(record.depthKm)}
      </p>
      <p className="muted">
        発表 {fmtDateTime(record.issueTime)}
        {/* 🏷️ Report-kind label (震度速報 / 震源・震度情報 /
            国外地震情報, Bot canon — 共通仕様 §3.3). It replaces the
            ad-hoc 「国外地震」 suffix that used to be the only kind
            distinction on this line. */}
        {" ／ "}
        {quakeKindLabel(record)}
        {record.foreign && coordLabel(record.lat, record.lon) ? ` ／ ${coordLabel(record.lat, record.lon)}` : ""}
      </p>
      <p className="muted">{tsunamiKindLabel(record.tsunamiKind, record.foreign)}</p>
      {/* 📡 Per-event attribution: the agencies that actually
          contributed this event (foreign quakes name CWA / USGS /
          EMSC-CSEM / BMKG), not a fixed JMA/P2P claim. */}
      <p className="muted">{quakeAttributionLine(record)}</p>
      {record.tsunamiText ? <p>{record.tsunamiText}</p> : null}
      <CanvasSlot
        build={async () => {
          const { points } = await loadAndResolveQuakePoints(record);
          return buildIntensityReportCanvas(points, record);
        }}
      />
      <CanvasSlot
        build={async () => {
          const { points } = await loadAndResolveQuakePoints(record);
          return buildIntensityMarkerCanvas(points, record);
        }}
      />
      {/* 📳 Observed LPGM (VXSE62 via DMDSS): the class ladder is
          its own (plain 1–4), shown as numbers, never as shindo. */}
      {record.lg ? (
        <>
          <h2>長周期地震動（最大{record.lg.maxLgInt}）</h2>
          <p className="muted">最大長周期地震動階級: {record.lg.maxLgInt}</p>
          {record.lg.areas.length > 0 ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>区域</th>
                  <th>最大長周期地震動階級</th>
                </tr>
              </thead>
              <tbody>
                {[...record.lg.areas]
                  .sort((a, b) => b.maxLgInt - a.maxLgInt)
                  .map((a) => (
                    <tr key={`${a.pref}-${a.name}`}>
                      <td>{a.name}</td>
                      <td>{a.maxLgInt}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          ) : null}
          {record.lg.stations.length > 0 ? (
            <p className="muted">
              観測点: {record.lg.stations.slice(0, 10).map((s) => `${s.name} 階級${s.lgInt}`).join("、")}
              {record.lg.stations.length > 10 ? ` ほか${record.lg.stations.length - 10}地点` : ""}
            </p>
          ) : null}
        </>
      ) : null}
      {prefRows.length > 0 ? (
        <>
          <h2>都道府県別の最大震度</h2>
          <table className="data-table">
            <thead>
              <tr>
                <th>都道府県</th>
                <th>最大震度</th>
              </tr>
            </thead>
            <tbody>
              {prefRows.map((r) => (
                <tr key={r.name}>
                  <td>{r.name}</td>
                  <td>
                    <ScaleBadge scale={r.scale} size="sm" /> {scaleLabel(r.scale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
      {stationRows.length > 0 ? (
        <>
          <h2>震度観測点（{stationRows.length}地点）</h2>
          <table className="data-table">
            <thead>
              <tr>
                <th>観測点</th>
                <th>震度</th>
              </tr>
            </thead>
            <tbody>
              {stationRows.map((p) => (
                <tr key={p.addr}>
                  <td>{p.addr}</td>
                  <td>
                    <ScaleBadge scale={p.scale} size="sm" /> {scaleLabel(p.scale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
      <p>
        <Link href="/quakes">地震一覧へ</Link>
      </p>
    </div>
  );
}
