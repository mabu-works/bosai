"use client";

/* bosai — kind sections shared by the dashboard and the per-kind
   detail pages (/[kind], DESIGN #27): the generic advisory panel,
   the FDMA damage-report section and the tide station table, plus
   the time / EEW headline formatters they and the dashboard use.
   Moved out of Dashboard.tsx unchanged so both surfaces render a
   kind exactly the same way. */

import { useState } from "react";
import {
  recentFdmaReports,
  tideStations,
  type EewValue,
  type FdmaDamageFiguresValue,
  type FdmaDamageRowValue,
} from "@/lib/a2s";
import {
  FDMA_COLOR,
  FDMA_HOUSE_FIGURES,
  FDMA_HUMAN_FIGURES,
  fdmaFigure,
  tideStandardLine,
  tideStandardStateColor,
  tideStandardStateLabel,
  type AdvisoryItem,
} from "@/lib/kind-labels";
import { cappedItems, fmtTime, parseJstTime } from "@/lib/core";

// 🕐 "M/D HH:MM" from a JST timestamp string (fmtTime already includes
// the date).
export function fmtDateTime(s: string | null | undefined): string {
  const d = parseJstTime(s ?? null);
  if (!d) return s ? String(s) : "―";
  return fmtTime(d);
}

export // 🚨 The EEW headline shown in the banner and the map panel.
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
export function AdvisorySection({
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
export function FdmaSection() {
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
const TIDE_TABLE_LIMIT = 30;
export function TideSection() {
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
              {expanded ? "上位30地点のみ表示" : "すべて表示"}
            </button>
          </>
        ) : null}
      </p>
    </section>
  );
}
