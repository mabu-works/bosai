"use client";

/* bosai — quake list (past 72 hours): merged records, newest first,
   each linking to its detail page. */

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchA2sQuakes, type MergedQuake } from "@/lib/a2s";
import { depthLabel, fmtTime, maxScaleText, parseJstTime, quakeKindLabel, showScaleBadge } from "@/lib/core";
import ScaleBadge from "./ScaleBadge";

function fmtDateTime(s: string): string {
  const d = parseJstTime(s);
  return d ? fmtTime(d) : s;
}

export default function QuakesList() {
  const [quakes, setQuakes] = useState<MergedQuake[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchA2sQuakes(undefined, 100).then((list) => {
      if (!cancelled) setQuakes(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (quakes === null) return <p className="muted">読み込み中…</p>;
  if (quakes.length === 0) return <p className="muted">過去72時間に表示できる地震がありません。</p>;
  return (
    <table className="data-table">
      <thead>
        <tr>
          <th>発生時刻</th>
          <th>震源</th>
          <th>種別</th>
          <th>規模</th>
          <th>深さ</th>
          <th>最大震度</th>
        </tr>
      </thead>
      <tbody>
        {quakes.map((q) => (
          <tr key={q.id}>
            <td>
              <Link href={`/quake?id=${encodeURIComponent(q.id)}`}>{fmtDateTime(q.time)}</Link>
            </td>
            <td>{q.hypocenter}</td>
            {/* 🏷️ Report-kind label (Bot canon — 共通仕様 §3.3). */}
            <td>{quakeKindLabel(q)}</td>
            <td>{q.magnitude !== null ? `M${q.magnitude}` : "―"}</td>
            <td>{depthLabel(q.depthKm)}</td>
            <td>
              {/* 📌 No badge for observation-less events (maxScale < 0);
                  the cell shows 「震度観測なし」 instead (判断記録 #10). */}
              {showScaleBadge(q.maxScale) ? <ScaleBadge scale={q.maxScale} size="sm" /> : maxScaleText(q.maxScale)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
