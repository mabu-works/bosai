// ==========================================
// 🗂️ 種別セクション（ダッシュボードと種別詳細で共有）
// /[kind]（DESIGN #27）。汎用の助言パネル、FDMA被害報告セクション、
// 潮位観測点テーブルと、それらとダッシュボードが使う時刻・EEW見出しの
// 整形、それに種別詳細の描画（components/KindDetail.tsx の移植）。
// components/KindSections.tsx と KindDetail.tsx の素JS移植で、
// 動作と言い回しは変えていない。
// ==========================================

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
} from "./lib/a2s.js";
import {
  FDMA_COLOR,
  FDMA_HOUSE_FIGURES,
  FDMA_HUMAN_FIGURES,
  KIND_LABELS,
  damAdvisoryItem,
  eewLgForecastLabel,
  evacuationColor,
  evacuationDistrictLines,
  evacuationLevelLabel,
  evacuationSourceLabel,
  evacuationTitle,
  fdmaFigure,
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
  tideStandardLine,
  tideStandardStateColor,
  tideStandardStateLabel,
  tornadoAdvisoryItem,
  volcanoAdvisoryItem,
  weatherInfoItem,
} from "./lib/kind-labels.js";
import {
  EEW_BANNER_WINDOW_MS,
  EVACUATION_LIFTED_WINDOW_MS,
  GRADE_LABELS,
  REFRESH_MS,
  ROAD_CLOSURE_LIFTED_WINDOW_MS,
  TSUNAMI_CANCEL_BANNER_WINDOW_MS,
  cappedItems,
  depthLabel,
  fmtTime,
  fmtTimeJst,
  parseAnyTime,
  parseJstTime,
  scaleLabel,
  tsunamiBannerVisible,
  tsunamiGradeLabel,
  warningsAreStale,
} from "./lib/core.js";
import { buildEewFillCanvas, buildTsunamiCoastCanvas } from "./lib/map-render.js";
import { eewLocalForecasts, loadPlaces } from "./lib/places.js";
import { canvasSlot, esc, fetchErrorHtml, scaleBadge } from "./common.js";

// 🕐 JSTのタイムスタンプ文字列から "M/D HH:MM" を作る
// （fmtTime は日付も含む）
export function fmtDateTime(s) {
  const d = parseJstTime(s ?? null);
  if (!d) return s ? String(s) : "―";
  return fmtTime(d);
}

// 🚨 バナーと地図パネルに出すEEWの見出し
export function eewHeadline(eew) {
  const base = eew.cancel ? "緊急地震速報（取消）" : eew.isWarn ? "緊急地震速報（警報）" : "緊急地震速報（予報）";
  const serial = eew.serial ? ` 第${eew.serial}報` : "";
  return base + serial + (eew.isFinal ? "（最終）" : "");
}

// 📋 助言種別のダッシュボードカード1件。汎用の助言項目
// （lib/kind-labels.js）から描く: Botの深刻度色のチップ、タイトル、
// メタ行、本文行。bosai に地図の表示面が無い種別は、このパネル／
// リスト形式で出す
// 📋 表示量（DESIGN #22）: 大量・定期更新の種別は `limit` を渡し、
// 先頭に要約（新しい順の `limit` 件、全件数、そのセクションの最新の
// 出典時刻）を置いて、残りはクライアント側で展開する。警報級の
// セクションは limit を省き常に全件表示する。項目が無ければ "" を
// 返す（React版は null を返していた）。`expanded` の既定は false。
// もっと見る／閉じるボタンは data-advisory-toggle を持ち、
// advisorySectionRender が処理をつなぐ
export function advisorySectionHtml({ title, items, limit, updatedAt, expanded = false }) {
  if (items.length === 0) return "";
  const { shown, hiddenCount } = cappedItems(items, limit, expanded);
  const collapsible = limit !== undefined && items.length > limit;
  let html = `<section class="card" data-section-title="${esc(title)}">`;
  html += `<h2>${esc(title)}</h2>`;
  if (updatedAt) html += `<p class="muted">最終更新 ${esc(fmtDateTime(updatedAt))}</p>`;
  for (const item of shown) {
    html += `<div class="advisory-block">`;
    html += `<h3><span class="kind-chip" style="background: ${esc(item.color)}" aria-hidden="true"></span>${esc(item.title)}</h3>`;
    if (item.meta) html += `<p class="muted">${esc(item.meta)}</p>`;
    for (const line of item.lines) html += `<p>${esc(line)}</p>`;
    html += `</div>`;
  }
  if (hiddenCount > 0) {
    html += `<p class="muted">全${items.length}件中 ${shown.length}件を表示 <button type="button" data-advisory-toggle="expand">すべて表示</button></p>`;
  } else if (collapsible && expanded) {
    html += `<p class="muted">全${items.length}件を表示中 <button type="button" data-advisory-toggle="collapse">一部のみ表示</button></p>`;
  }
  html += `</section>`;
  return html;
}

// 📋 助言セクションを `root` へ描き（中身は入れ替え）、もっと見る／
// 閉じるボタンに素JSの状態で処理をつなぐ。`state` は任意の
// { expanded } の入れ物で、呼び出し側が描き直しをまたいで保持すれば
// 展開表示がストア更新後も残る。省略時は新しい折りたたみ状態を使う。
// 実際に使った state の入れ物を返す
export function advisorySectionRender(root, { title, items, limit, updatedAt }, state = { expanded: false }) {
  root.innerHTML = advisorySectionHtml({ title, items, limit, updatedAt, expanded: state.expanded });
  const btn = root.querySelector("[data-advisory-toggle]");
  if (btn) {
    btn.addEventListener("click", () => {
      state.expanded = btn.getAttribute("data-advisory-toggle") === "expand";
      advisorySectionRender(root, { title, items, limit, updatedAt }, state);
    });
  }
  return state;
}

// 🚒 FDMA被害表（人的または住家）1つ: 都道府県行と合計行。出典が
// 空のセルは fdmaFigure で "―"（未報告）と描く。明示された 0 との
// 区別こそがこの表の要点なので、セルを落とすことは決してしない
function fdmaDamageTableHtml(caption, figures, rows, total) {
  let html = `<h4>${esc(caption)}</h4>`;
  html += `<table class="data-table"><thead><tr><th>都道府県</th>`;
  for (const f of figures) html += `<th>${esc(f.label)}</th>`;
  html += `</tr></thead><tbody>`;
  for (const row of [...rows, total]) {
    html += `<tr><td>${esc(row.name)}</td>`;
    for (const f of figures) html += `<td>${esc(fdmaFigure(row[f.key]))}</td>`;
    html += `</tr>`;
  }
  html += `</tbody></table>`;
  return html;
}

// 🚒 FDMA被害報告パネル（DESIGN #20）: 汎用の助言形式ではなく
// 専用セクションで、構造化された被害表そのものが中身。本部（HQ）の
// 項目は他のパネルのリストと同様に件数を絞る
const FDMA_HQ_LIMIT = 10;

function fdmaSectionHtml() {
  const reports = recentFdmaReports(3);
  if (reports.length === 0) return "";
  let html = `<section class="card"><h2>災害被害報（消防庁）</h2>`;
  for (const v of reports) {
    const hqShown = v.hq.slice(0, FDMA_HQ_LIMIT);
    const hqRest = v.hq.length - hqShown.length;
    html += `<div class="advisory-block">`;
    html += `<h3><span class="kind-chip" style="background: ${esc(FDMA_COLOR)}" aria-hidden="true"></span>${esc(v.titleCore)}（第${esc(v.reportNo)}報）</h3>`;
    const meta = [
      `${fmtDateTime(v.publishedAt)}公表`,
      v.issuer,
      v.areas.length > 0 ? `対象地域: ${v.areas.join("、")}` : null,
    ]
      .filter(Boolean)
      .join(" ／ ");
    html += `<p class="muted">${esc(meta)}</p>`;
    html += fdmaDamageTableHtml("人的被害", FDMA_HUMAN_FIGURES, v.damagePrefectures, v.damageTotal);
    html += fdmaDamageTableHtml("住家被害", FDMA_HOUSE_FIGURES, v.damagePrefectures, v.damageTotal);
    if (v.evacuationNote) html += `<p>${esc(v.evacuationNote)}</p>`;
    if (v.evacuationPrefectures.length > 0) {
      html += `<h4>避難指示等の状況</h4>`;
      html += `<table class="data-table"><thead><tr><th>都道府県</th><th>緊急安全確保 市区町村</th><th>緊急安全確保 世帯</th><th>緊急安全確保 人数</th><th>避難指示 市区町村</th><th>避難指示 世帯</th><th>避難指示 人数</th></tr></thead><tbody>`;
      for (const row of [...v.evacuationPrefectures, ...(v.evacuationTotal ? [v.evacuationTotal] : [])]) {
        html +=
          `<tr><td>${esc(row.name)}</td>` +
          `<td>${esc(fdmaFigure(row.emergencyMunicipalities))}</td>` +
          `<td>${esc(fdmaFigure(row.emergencyHouseholds))}</td>` +
          `<td>${esc(fdmaFigure(row.emergencyPersons))}</td>` +
          `<td>${esc(fdmaFigure(row.instructionMunicipalities))}</td>` +
          `<td>${esc(fdmaFigure(row.instructionHouseholds))}</td>` +
          `<td>${esc(fdmaFigure(row.instructionPersons))}</td></tr>`;
      }
      html += `</tbody></table>`;
    }
    if (hqShown.length > 0) {
      const hqText = hqShown
        .map(
          (h) =>
            `${h.prefecture}${h.body ? ` ${h.body}` : ""}${h.establishedText ? `（${h.establishedText}設置${h.abolishedText ? `、${h.abolishedText}廃止` : ""}）` : ""}`,
        )
        .join("、");
      html += `<p>災害対策本部等: ${esc(hqText)}${hqRest > 0 ? ` ほか${hqRest}件` : ""}</p>`;
    }
    if (v.sourceUrl) {
      html += `<p class="muted">出典: <a href="${esc(v.sourceUrl)}" target="_blank" rel="noreferrer">消防庁 被害報（PDF）</a> ｜A.A.S 編集電文</p>`;
    }
    html += `</div>`;
  }
  html += `</section>`;
  return html;
}

// 🚒 FDMA被害報告パネルを `root` へ描く（中身は入れ替え）。報告が
// 無ければ何も描かない。React版が null を返していたのと正確に同じ
export function renderFdmaSection(root) {
  root.innerHTML = fdmaSectionHtml();
}

// 🌊 潮位観測点テーブル（DESIGN #20）: 保持中の全観測点を
// アクセサの順（警報基準の観測点が先、次に本日の偏差が大きい順）で
// 並べ、ダッシュボード用に全件数を明記したうえで件数を絞る。この
// 上限は DESIGN #22 以来の要約優先の絞りで、残りはクライアント側で
// 展開する。潮位は各観測点の基準面からの cm
const TIDE_TABLE_LIMIT = 30;

// 📌 展開状態はルート要素ごとに保持し、同じルートへのストア連動の
// 再描画でも展開表示を保つ
const tideStateByRoot = new WeakMap();

function tideSectionHtml(expanded) {
  const stations = tideStations();
  if (stations.length === 0) return "";
  // 📋 他の大量セクションと同様に要約優先（DESIGN #22）:
  // アクセサの順（警報基準の観測点が先）のおかげで、折りたたみ
  // 表示には最も関係の深い観測点が残る
  const { shown } = cappedItems(stations, TIDE_TABLE_LIMIT, expanded);
  const latestObserved = stations.reduce((acc, v) => (acc === null || v.observedAt > acc ? v.observedAt : acc), null);
  const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
  let html = `<section class="card"><h2>潮位観測情報</h2>`;
  html += `<table class="data-table"><thead><tr><th>観測点</th><th>運営</th><th>潮位</th><th>天文潮位</th><th>偏差</th><th>本日最大（潮位／偏差）</th><th>観測時刻</th><th>基準</th></tr></thead><tbody>`;
  for (const v of shown) {
    const line = tideStandardLine(v);
    html +=
      `<tr><td>${esc(v.stationName)}${v.cityName ? `（${esc(v.cityName)}）` : ""}</td>` +
      `<td>${esc(v.operatorName)}</td>` +
      `<td>${esc(v.levelCm)}cm</td>` +
      `<td>${esc(v.astroCm)}cm</td>` +
      `<td>${esc(signed(v.departureCm))}cm</td>` +
      `<td>${esc(v.maxLevelCm)}cm／${esc(signed(v.maxDepartureCm))}cm</td>` +
      `<td>${esc(fmtDateTime(v.observedAt))}</td>` +
      `<td><span class="kind-chip" style="background: ${esc(tideStandardStateColor(v.standardState))}" aria-hidden="true"></span> ${esc(tideStandardStateLabel(v.standardState))}` +
      (line ? `<br><span class="muted">${esc(line)}</span>` : "") +
      `</td></tr>`;
  }
  html += `</tbody></table>`;
  html +=
    `<p class="muted">全${stations.length}地点${shown.length < stations.length ? `（偏差の大きい上位${shown.length}地点を表示）` : ""}。潮位は各観測点の基準面からの値です。` +
    (latestObserved ? ` 最新の観測は ${esc(fmtDateTime(latestObserved))}。` : "") +
    (stations.length > TIDE_TABLE_LIMIT
      ? ` <button type="button" data-tide-toggle>${expanded ? "上位30地点のみ表示" : "すべて表示"}</button>`
      : "") +
    `</p>`;
  html += `</section>`;
  return html;
}

// 🌊 潮位観測点テーブルを `root` へ描き（中身は入れ替え）、展開／
// 折りたたみボタンに処理をつなぐ。`state` は描き直しをまたいで
// 保持する任意の { expanded } の入れ物で、省略時はルート要素ごとに
// 状態を保持する。観測点が無ければ何も描かない。実際に使った
// state の入れ物を返す
export function renderTideSection(root, state) {
  const holder = state ?? tideStateByRoot.get(root) ?? { expanded: false };
  tideStateByRoot.set(root, holder);
  root.innerHTML = tideSectionHtml(holder.expanded);
  const btn = root.querySelector("[data-tide-toggle]");
  if (btn) {
    btn.addEventListener("click", () => {
      holder.expanded = !holder.expanded;
      renderTideSection(root, holder);
    });
  }
  return holder;
}

// ==========================================
// 📄 種別詳細ページの本体
// /[kind]（DESIGN #27）。同じライブストア、同じアクセサ、同じ項目
// マッパー、同じセクション部品をダッシュボードと共有し、1種別に
// 絞る: 詳細ページはトップページがその種別に出す見た目を正確に
// そのまま出す。ダッシュボードが有効な間だけ出す種別（EEW／津波の
// バナー、警報、台風）は、ここでは消えずにダッシュボード自身の
// 空状態の文言を出す。読み込み失敗は、終わらない読み込み中では
// なく、再試行できる失敗として読める形にする（判断記録 #21）。
// 更新間隔タイマーを止め、ストアのリスナーを外す後片付け関数を返す。
// ==========================================
export function renderKindDetail(root, slug) {
  let nowMs = Date.now();
  let status = null;
  let places = [];
  let a2sFailed = false;
  let a2sLoaded = false;
  let disposed = false;
  // 📌 助言と潮位セクションの展開／折りたたみ状態。ストア連動の
  // 再描画をまたいで保持する
  const advisoryStates = new Map();
  const tideState = { expanded: false };
  const advisoryStateFor = (title) => {
    if (!advisoryStates.has(title)) advisoryStates.set(title, { expanded: false });
    return advisoryStates.get(title);
  };

  const refresh = () => {
    void refreshA2sEvents().then((ok) => {
      a2sFailed = !ok;
      if (ok) a2sLoaded = true;
      if (!disposed) render();
    });
    void refreshA2sWaterEvents();
    void refreshA2sRoadClosureEvents();
    void fetchA2sStatus()
      .then((s) => {
        if (s) {
          status = s;
          if (!disposed) render();
        }
      })
      .catch(() => {});
    nowMs = Date.now();
    render();
  };

  function emptyStateEl() {
    const section = document.createElement("section");
    section.className = "card";
    const label = KIND_LABELS[slug] ?? slug;
    if (a2sFailed) {
      section.innerHTML = fetchErrorHtml(`${label}を取得できませんでした。`);
      const btn = section.querySelector(".retry-btn");
      if (btn) btn.addEventListener("click", () => refresh());
    } else if (a2sLoaded) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = `現在、表示できる${label}はありません。`;
      section.appendChild(p);
    } else {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = `${label}を取得しています…`;
      section.appendChild(p);
    }
    return section;
  }

  function statusLineEl() {
    const connState = a2sConnectionState(nowMs);
    const dataUpdatedDate = parseAnyTime(a2sDataUpdatedAt());
    const p = document.createElement("p");
    p.className = "status-line muted";
    let text =
      connState === "connected"
        ? status?.eewDelivery
          ? "A.A.S: 接続中（EEW配信あり）"
          : "A.A.S: 接続中"
        : connState === "reconnecting"
          ? "A.A.S: 再接続中…"
          : "A.A.S: 接続できません";
    if (dataUpdatedDate) {
      text += ` ｜ 最終更新 ${fmtTimeJst(dataUpdatedDate)}（日本時間）${connState !== "connected" ? "（更新が止まっています）" : ""}`;
    }
    p.textContent = text;
    return p;
  }

  // 📌 種別ごとの本体要素（または空状態）を作る。React版がスラッグ
  // ごとに選んでいたのと正確に同じ選び方
  function bodyEl() {
    if (slug === "eew") {
      const eew = currentEew();
      const eewIssueMs = eew ? (parseJstTime(eew.issueTime)?.getTime() ?? null) : null;
      const showEew =
        eew !== null &&
        eewIssueMs !== null &&
        nowMs - eewIssueMs <= EEW_BANNER_WINDOW_MS &&
        eewIssueMs - nowMs <= 60_000;
      if (!(showEew && eew)) return emptyStateEl();
      const placeForecasts = eewLocalForecasts(eew, places);
      const section = document.createElement("section");
      section.className = `banner ${eew.cancel ? "banner-cancel" : "banner-eew"}`;
      section.setAttribute("aria-live", "polite");
      let html = `<div class="banner-head"><strong>${esc(eewHeadline(eew))}</strong>${scaleBadge(eew.estScale, "lg")}</div>`;
      html += `<p>${esc(fmtDateTime(eew.originTime))}ごろ ${esc(eew.hypocenter)} 深さ${esc(depthLabel(eew.estDepthKm))} ${eew.estMagnitude !== null ? `M${esc(eew.estMagnitude)}` : ""}${eew.isAssumption ? "（仮定震源要素）" : ""}</p>`;
      const lgLabel = eewLgForecastLabel(eew);
      if (lgLabel) html += `<p>${esc(lgLabel)}</p>`;
      if (placeForecasts.length > 0) {
        html += `<ul class="place-forecasts">`;
        for (const f of placeForecasts) {
          html += `<li>${esc(f.place)}（${esc(f.areaName)}）: 予測震度 ${scaleBadge(f.scale, "sm")}</li>`;
        }
        html += `</ul>`;
      }
      if (!eew.cancel) {
        html += `<table class="data-table"><thead><tr><th>地域</th><th>予測震度</th><th>到達予想</th></tr></thead><tbody>`;
        const areas = [...eew.areas].sort((a, b) => b.scale - a.scale).slice(0, 8);
        for (const a of areas) {
          html += `<tr><td>${esc(a.name)}</td><td>${esc(scaleLabel(a.scale))}${a.scaleTo === 99 ? "以上" : ""}</td><td>${esc(a.arrival ?? "―")}</td></tr>`;
        }
        html += `</tbody></table>`;
      }
      section.innerHTML = html;
      if (!eew.cancel) {
        const slotHost = document.createElement("div");
        section.appendChild(slotHost);
        void canvasSlot(slotHost, async () => {
          const result = await buildEewFillCanvas(eew, eewHeadline(eew));
          return result ? result.canvas : null;
        });
      }
      return section;
    }

    if (slug === "tsunami") {
      const tsunami = currentTsunami();
      const tsunamiMs = tsunami ? (parseJstTime(tsunami.time)?.getTime() ?? null) : null;
      const showTsunami = tsunamiBannerVisible(tsunami, nowMs);
      const showTsunamiCancel =
        tsunami !== null &&
        tsunami.cancelled &&
        tsunamiMs !== null &&
        nowMs - tsunamiMs <= TSUNAMI_CANCEL_BANNER_WINDOW_MS;
      if (showTsunami && tsunami) {
        const section = document.createElement("section");
        section.className = "banner banner-tsunami";
        section.setAttribute("aria-live", "polite");
        let html = `<div class="banner-head"><strong>${esc(tsunamiGradeLabel(tsunami.grade, tsunami.areas) ?? "津波情報")}</strong><span>${esc(fmtDateTime(tsunami.time))}発表</span></div>`;
        html += `<table class="data-table"><thead><tr><th>区域</th><th>種別</th><th>予想高さ</th><th>到達予想</th></tr></thead><tbody>`;
        for (const a of tsunami.areas.filter((x) => !x.cancelled)) {
          html += `<tr><td>${esc(a.name)}</td><td>${esc(GRADE_LABELS[a.grade] ?? "―")}</td><td>${esc(a.maxHeight ?? "―")}</td><td>${esc(a.arrival ?? "―")}</td></tr>`;
        }
        html += `</tbody></table>`;
        if (tsunami.observations.length > 0) {
          html += `<h3>津波の観測値</h3>`;
          html += `<table class="data-table"><thead><tr><th>観測地点</th><th>高さ</th><th>観測時刻</th><th>区分</th></tr></thead><tbody>`;
          for (const o of tsunami.observations) {
            html += `<tr><td>${esc(o.station)}</td><td>${esc(o.heightLabel || "―")}</td><td>${esc(o.observedAt || "―")}</td><td>${o.offshore ? "沖合" : "沿岸"}</td></tr>`;
          }
          html += `</tbody></table>`;
        }
        section.innerHTML = html;
        const slotHost = document.createElement("div");
        section.appendChild(slotHost);
        void canvasSlot(slotHost, () => buildTsunamiCoastCanvas(tsunami));
        return section;
      }
      if (showTsunamiCancel) {
        const section = document.createElement("section");
        section.className = "banner banner-cancel";
        section.setAttribute("aria-live", "polite");
        section.innerHTML = `<strong>津波警報・注意報は解除されました</strong><span>（${esc(fmtDateTime(tsunami?.time))}発表分）</span>`;
        return section;
      }
      return emptyStateEl();
    }

    if (slug === "evacuation") {
      const evacuations = activeEvacuations();
      const liftedEvacuations = recentLiftedEvacuations().filter((v) => {
        const t = parseJstTime(v.announcedAt ?? v.time)?.getTime() ?? null;
        return t !== null && nowMs - t <= EVACUATION_LIFTED_WINDOW_MS && t - nowMs <= 60_000;
      });
      if (evacuations.length === 0 && liftedEvacuations.length === 0) return emptyStateEl();
      const section = document.createElement("section");
      section.className = "card";
      section.setAttribute("aria-live", "polite");
      let html = `<h2>避難情報</h2>`;
      for (const v of evacuations) {
        const districts = evacuationDistrictLines(v);
        const rest = v.districts.length - districts.length;
        html += `<div class="advisory-block">`;
        html += `<h3><span class="kind-chip" style="background: ${esc(evacuationColor(v))}" aria-hidden="true"></span>${esc(evacuationTitle(v))}</h3>`;
        if (!v.official) {
          html += `<p class="evac-unofficial">⚠️ 非公式ソース（Yahoo!天気・災害）: この情報は公式ポータル由来ではありません。避難の判断は自治体・都道府県の公式発表を確認してください</p>`;
        }
        const meta = [
          v.maxLevel !== null ? evacuationLevelLabel(v.maxLevel) : null,
          v.headline || null,
          v.announcedAt ? `${v.announcedAt}発表` : null,
          v.totalHouseholds !== null ? `対象 ${v.totalHouseholds.toLocaleString("ja-JP")}世帯` : null,
          v.totalPeople !== null ? `${v.totalPeople.toLocaleString("ja-JP")}人` : null,
        ]
          .filter(Boolean)
          .join(" ／ ");
        html += `<p class="muted">${esc(meta)}</p>`;
        if (districts.length > 0) {
          html += `<p>対象地区（${v.districts.length}地区）: ${esc(districts.join("、"))}${rest > 0 ? ` ほか${rest}地区` : ""}</p>`;
        }
        if (v.sourceUrl) {
          html += `<p class="muted">出典: <a href="${esc(v.sourceUrl)}" target="_blank" rel="noreferrer">${esc(evacuationSourceLabel(v))}</a> ｜A.A.S 編集電文</p>`;
        }
        html += `</div>`;
      }
      for (const v of liftedEvacuations) {
        html += `<p class="muted">${esc(evacuationTitle(v))}（${esc(fmtDateTime(v.announcedAt ?? v.time))}発表分）</p>`;
      }
      section.innerHTML = html;
      return section;
    }

    if (slug === "warning") {
      const warnings = activeWarnings();
      if (warnings.length === 0) return emptyStateEl();
      const warningsStale = warningsAreStale(warnings, nowMs);
      const section = document.createElement("section");
      section.className = "card";
      let html = `<h2>気象警報・注意報</h2>`;
      if (warningsStale) {
        html += `<p class="muted">警報・注意報は、気象庁の新しい防災気象情報への移行作業中のため表示を停止しています</p>`;
      } else {
        for (const w of warnings) {
          html += `<div class="warning-block">`;
          html += `<h3>${esc(w.prefName)} ${esc(w.areaName)}</h3>`;
          if (issuedMeta(w.reportDatetime)) html += `<p class="muted">${esc(issuedMeta(w.reportDatetime))}</p>`;
          html += `<p class="muted">${esc(w.headline)}</p>`;
          html += `<ul class="warning-items">`;
          for (const item of w.warnings) {
            html += `<li${item.status.includes("解除") ? ` class="muted"` : ""}>${esc(item.name)}（${esc(item.status)}）</li>`;
          }
          html += `</ul></div>`;
        }
      }
      section.innerHTML = html;
      return section;
    }

    if (slug === "typhoon") {
      const typhoons = activeTyphoons();
      if (typhoons.length === 0) return emptyStateEl();
      const section = document.createElement("section");
      section.className = "card";
      let html = `<h2>台風情報</h2>`;
      for (const t of typhoons) {
        html += `<div class="typhoon-block"><h3>台風第${esc(t.number ?? "―")}号（${esc(t.name)}）</h3>`;
        for (const line of t.lines) html += `<p>${esc(line)}</p>`;
        html += `</div>`;
      }
      section.innerHTML = html;
      return section;
    }

    if (slug === "tide") {
      if (tideStations().length === 0) return emptyStateEl();
      const host = document.createElement("div");
      renderTideSection(host, tideState);
      return host;
    }

    if (slug === "fdma-report") {
      if (recentFdmaReports(3).length === 0) return emptyStateEl();
      const host = document.createElement("div");
      renderFdmaSection(host);
      return host;
    }

    // 📋 汎用の助言種別: ダッシュボード自身のセクションタイトル、
    // 項目マッパー、limit、updatedAt を種別ごとに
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
    const sedimentItems = (() => {
      if (slug !== "sediment") return [];
      const sediments = activeSediments();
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

    const sections = {
      "power-outage": { title: "停電情報", items: activePowerOutages().map(powerOutageItem), limit: 20 },
      "telecom-outage": { title: "通信障害情報", items: activeTelecomOutages().map(telecomOutageItem), limit: 20 },
      "quake-advisory": { title: "地震関連の臨時・解説情報", items: recentQuakeAdvisories(5).map(quakeAdvisoryItem) },
      flood: { title: "指定河川洪水予報", items: activeFloods().map(floodAdvisoryItem) },
      sediment: { title: "土砂災害警戒情報", items: sedimentItems },
      tornado: { title: "竜巻注意情報", items: recentTornadoes(5).map(tornadoAdvisoryItem) },
      "record-rain": { title: "記録的短時間大雨情報", items: recentRecordRains(5).map(recordRainAdvisoryItem) },
      "linear-rain": { title: "顕著な大雨に関する情報", items: recentLinearRains(5).map(linearRainAdvisoryItem) },
      "weather-info": { title: "気象情報", items: recentWeatherInfos(5).map(weatherInfoItem) },
      outlook: {
        title: "見通し情報",
        items: outlooks.map(outlookItem),
        limit: 5,
        updatedAt: outlooks[0]?.reportDatetime ?? null,
      },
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
        updatedAt: roadClosures.reduce((max, v) => (max === null || v.time > max ? v.time : max), null),
      },
    };
    const sectionDef = sections[slug];
    if (!sectionDef) return null;
    if (sectionDef.items.length === 0 && liftedRoadClosures.length === 0) return emptyStateEl();

    const fragment = document.createDocumentFragment();
    const mainHost = document.createElement("div");
    advisorySectionRender(mainHost, sectionDef, advisoryStateFor(sectionDef.title));
    fragment.appendChild(mainHost);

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
    if (riverPartial) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = `河川データは取得途中です（${riverRecordCount().toLocaleString("ja-JP")} / ${(status?.counts?.river ?? 0).toLocaleString("ja-JP")} 観測点）。氾濫注意を超えた観測点がまだ表示されていない場合があります。`;
      fragment.appendChild(p);
    }
    if (roadPartial) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = `道路規制情報は取得途中です（${roadClosureRecordCount().toLocaleString("ja-JP")} / ${(status?.counts?.["road-closure"] ?? 0).toLocaleString("ja-JP")} 件）。まだ表示されていない規制がある場合があります。`;
      fragment.appendChild(p);
    }
    if (slug === "road-closure") {
      const liftedHost = document.createElement("div");
      const liftedDef = { title: "道路規制情報（解除）", items: liftedRoadClosures.map(roadClosureItem), limit: 20 };
      advisorySectionRender(liftedHost, liftedDef, advisoryStateFor(liftedDef.title));
      fragment.appendChild(liftedHost);
    }
    const wrapper = document.createElement("div");
    wrapper.appendChild(fragment);
    return wrapper;
  }

  function render() {
    if (disposed) return;
    const dashboard = document.createElement("div");
    dashboard.className = "dashboard";
    const body = bodyEl();
    if (body) dashboard.appendChild(body);
    dashboard.appendChild(statusLineEl());
    root.replaceChildren(dashboard);
  }

  // 📡 ライブストア: ストリーム＋定期REST回収＋ステータス
  // （ダッシュボードの起動処理、そのまま）
  places = loadPlaces();
  setA2sOnChange(() => {
    if (!disposed) render();
  });
  startA2sStream();
  refresh();
  const timer = setInterval(refresh, REFRESH_MS);

  return () => {
    disposed = true;
    clearInterval(timer);
    setA2sOnChange(null);
  };
}
