// ==========================================
// 📄 サブページ群（素JS移植）
// components/QuakesList.tsx、QuakeDetail.tsx、ForecastCompare.tsx、
// StatsView.tsx、StationTable.tsx、AmedasTable.tsx、RiverTable.tsx
// の移植。Reactは使わず、各 render* 関数がルート要素を受け取って
// そこへ描き、描画のたびに自分の操作部品（日／期間ボタン、検索欄、
// 再試行ボタン）へ処理をつなぐ。埋め込むデータ値はすべて
// ./common.js の esc() でエスケープする。scaleBadge() /
// fetchErrorHtml() は、その共有モジュールが作る信頼済みHTMLを返す。
// ==========================================

import { esc, scaleBadge, fetchErrorHtml } from "./common.js";
import { fetchA2sQuakes, QUAKE_LIST_LIMIT, withinQuakeWindow } from "./lib/a2s.js";
import { quakeAttributionLine } from "./lib/attribution.js";
import {
  coordLabel,
  depthLabel,
  fetchJson,
  fmtTime,
  fmtTimeJst,
  maxScaleText,
  parseJstTime,
  quakeKindLabel,
  scaleLabel,
  showScaleBadge,
  tsunamiKindLabel,
  WMO_WEATHER,
} from "./lib/core.js";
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
} from "./lib/forecast-compare.js";
import { loadAndResolveQuakePoints } from "./lib/map-data.js";
import { MAP_SCALE_COLORS, mapScaleColor } from "./lib/map-geo.js";
import { buildIntensityMarkerCanvas, buildIntensityReportCanvas } from "./lib/map-render.js";
import { intensityBandCounts } from "./lib/quake-summary.js";
import { riverRowsOf } from "./lib/master.js";
import {
  aggregateQuakeStats,
  AMEDAS_LATEST_URL,
  AMEDAS_MAP_URL,
  AMEDAS_TABLE_URL,
  buildAmedasRows,
  fetchHistory,
  parseHistoryQuake,
  WIND_DIRS,
  amedasTimestamp,
} from "./lib/stats.js";

// ==========================================
// 🔧 移植版で共有するヘルパー
// ==========================================
function fmtDateTime(s) {
  const d = parseJstTime(s);
  return d ? fmtTime(d) : s;
}

// 🔁 fetchErrorHtml() の出力の中の再試行ボタンに処理をつなぐ
function wireRetry(root, onRetry) {
  const btn = root.querySelector(".retry-btn");
  if (btn) btn.addEventListener("click", onRetry);
}

// 🗺️ components/CanvasSlot.tsx の移植: 非同期ビルダーの実行中は
// 読み込み中の文言を出し、終わったらキャンバス（class "map-canvas"）に
// 置き換える。ビルダーが null を返すか失敗したらスロット自体を取り除く
function mountCanvasSlot(slot, build) {
  if (!slot) return;
  slot.innerHTML = `<p class="muted">地図を生成しています…</p>`;
  Promise.resolve()
    .then(build)
    .then((canvas) => {
      if (!canvas) {
        slot.remove();
        return;
      }
      slot.innerHTML = "";
      canvas.className = "map-canvas";
      slot.appendChild(canvas);
    })
    .catch(() => {
      slot.remove();
    });
}

// ==========================================
// 🌋 地震一覧（components/QuakesList.tsx）
// ==========================================
export function renderQuakesList(root) {
  let cancelled = false;

  async function load() {
    root.innerHTML = `<p class="muted">読み込み中…</p>`;
    try {
      const list = await fetchA2sQuakes(undefined, QUAKE_LIST_LIMIT);
      if (cancelled) return;
      const now = Date.now();
      const quakes = list.filter((q) => withinQuakeWindow(q, now));
      if (quakes.length === 0) {
        root.innerHTML = `<p class="muted">過去72時間に表示できる地震がありません。</p>`;
        return;
      }
      const rows = quakes
        .map(
          (q) => `<tr>
            <td><a href="/quake?id=${esc(encodeURIComponent(q.id))}">${esc(fmtDateTime(q.time))}</a></td>
            <td>${esc(q.hypocenter)}</td>
            <td>${esc(quakeKindLabel(q))}</td>
            <td>${esc(q.magnitude !== null ? `M${q.magnitude}` : "―")}</td>
            <td>${esc(depthLabel(q.depthKm))}</td>
            <td>${showScaleBadge(q.maxScale) ? scaleBadge(q.maxScale, "sm") : esc(maxScaleText(q.maxScale))}</td>
          </tr>`,
        )
        .join("");
      root.innerHTML = `<table class="data-table">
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
        <tbody>${rows}</tbody>
      </table>`;
    } catch {
      if (cancelled) return;
      root.innerHTML = fetchErrorHtml("地震一覧を取得できませんでした。");
      wireRetry(root, () => {
        void load();
      });
    }
  }

  void load();
  return () => {
    cancelled = true;
  };
}

// ==========================================
// 🔍 地震詳細（components/QuakeDetail.tsx）
// ==========================================
export function renderQuakeDetail(root, quakeId) {
  let cancelled = false;

  function renderError() {
    root.innerHTML = `<div>
      ${fetchErrorHtml("地震情報を取得できませんでした。")}
      <p><a href="/quakes">地震一覧へ</a></p>
    </div>`;
    wireRetry(root, () => {
      void load();
    });
  }

  function renderMissing() {
    root.innerHTML = `<div>
      <p>指定された地震が見つかりませんでした（A.A.S の保持期間を過ぎた地震、または直近の取得範囲に含まれない地震は表示できません）。</p>
      <p><a href="/quakes">地震一覧へ</a></p>
    </div>`;
  }

  function renderFound(record) {
    // 📌 都道府県の要約は地域の点から、観測点の一覧は実測の点から
    // 強い順に作る
    const prefRows = record.points
      .filter((p) => p.isArea)
      .map((p) => ({ name: p.pref, scale: p.scale }))
      .sort((a, b) => b.scale - a.scale);
    const stationRows = record.points.filter((p) => !p.isArea).sort((a, b) => b.scale - a.scale);

    // 🔢 指標カード（判断記録 #29）: 最大震度・マグニチュード・
    // 震源の深さを大きな数字で出す。最大震度のカード地は地図と
    // 同じ震度色（lib/map-geo.js の色表）で塗り、震度4のときだけ
    // 地図マーカーと同じ規則で文字を暗くする。値が無い項目は
    // 「―」とし、数値を合成しない
    const scaleCardStyle =
      record.maxScale >= 0
        ? ` style="background-color:${mapScaleColor(record.maxScale)};color:${record.maxScale === 40 ? "#212121" : "#ffffff"}"`
        : "";
    const cardsHtml = `<div class="quake-indicators">
      <div class="qi-card"${scaleCardStyle}>
        <span class="qi-label">最大震度</span>
        <span class="qi-value">${esc(record.maxScale >= 0 ? scaleLabel(record.maxScale) : "―")}</span>
      </div>
      <div class="qi-card">
        <span class="qi-label">マグニチュード</span>
        <span class="qi-value">${esc(record.magnitude !== null ? String(record.magnitude) : "―")}</span>
      </div>
      <div class="qi-card">
        <span class="qi-label">震源の深さ</span>
        <span class="qi-value">${esc(record.depthKm !== null ? depthLabel(record.depthKm) : "―")}</span>
      </div>
    </div>`;

    let html = `<div>
      <h1>${esc(fmtDateTime(record.time))}ごろ ${esc(record.hypocenter)}の地震</h1>
      <p class="quake-summary">${showScaleBadge(record.maxScale) ? `${scaleBadge(record.maxScale, "lg")} ` : ""}${esc(maxScaleText(record.maxScale))} ／ ${esc(record.magnitude !== null ? `M${record.magnitude}` : "M―")} ／ 深さ${esc(depthLabel(record.depthKm))}</p>
      ${cardsHtml}
      <p class="muted">発表 ${esc(fmtDateTime(record.issueTime))} ／ ${esc(quakeKindLabel(record))}${record.foreign && coordLabel(record.lat, record.lon) ? ` ／ ${esc(coordLabel(record.lat, record.lon))}` : ""}</p>
      <p class="muted">${esc(tsunamiKindLabel(record.tsunamiKind, record.foreign))}</p>
      <p class="muted">${esc(quakeAttributionLine(record))}</p>`;
    if (record.tsunamiText) html += `<p>${esc(record.tsunamiText)}</p>`;
    html += `<div><div data-canvas-slot="report"></div></div>`;
    html += `<div><div data-canvas-slot="marker"></div></div>`;

    // 📊 震度別の区域数ストリップ（判断記録 #29）: 地域の点が
    // あるイベントだけ、地図の下に震度色のセルで出す。区域数が
    // 導けないイベントでは帯自体を出さない
    const bands = intensityBandCounts(record.points);
    if (bands) {
      const cells = bands
        .map(
          (b) =>
            `<div class="scale-cell" style="background-color:${MAP_SCALE_COLORS[b.scale]};color:${b.scale === 40 ? "#212121" : "#ffffff"}"><span class="scale-cell-label">震度${esc(b.label)}</span><span class="scale-cell-count">${esc(b.count)}</span></div>`,
        )
        .join("");
      html += `<h2>震度別の区域数</h2>
        <div class="scale-strip">${cells}</div>`;
    }

    if (record.lg) {
      html += `<h2>長周期地震動（最大${esc(record.lg.maxLgInt)}）</h2>
        <p class="muted">最大長周期地震動階級: ${esc(record.lg.maxLgInt)}</p>`;
      if (record.lg.areas.length > 0) {
        const areaRows = [...record.lg.areas]
          .sort((a, b) => b.maxLgInt - a.maxLgInt)
          .map((a) => `<tr><td>${esc(a.name)}</td><td>${esc(a.maxLgInt)}</td></tr>`)
          .join("");
        html += `<table class="data-table">
          <thead>
            <tr>
              <th>区域</th>
              <th>最大長周期地震動階級</th>
            </tr>
          </thead>
          <tbody>${areaRows}</tbody>
        </table>`;
      }
      if (record.lg.stations.length > 0) {
        const stationText =
          record.lg.stations
            .slice(0, 10)
            .map((s) => `${s.name} 階級${s.lgInt}`)
            .join("、") + (record.lg.stations.length > 10 ? ` ほか${record.lg.stations.length - 10}地点` : "");
        html += `<p class="muted">観測点: ${esc(stationText)}</p>`;
      }
    }

    if (prefRows.length > 0) {
      const rows = prefRows
        .map((r) => `<tr><td>${esc(r.name)}</td><td>${scaleBadge(r.scale, "sm")} ${esc(scaleLabel(r.scale))}</td></tr>`)
        .join("");
      html += `<h2>都道府県別の最大震度</h2>
        <table class="data-table">
          <thead>
            <tr>
              <th>都道府県</th>
              <th>最大震度</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>`;
    }

    if (stationRows.length > 0) {
      const rows = stationRows
        .map((p) => `<tr><td>${esc(p.addr)}</td><td>${scaleBadge(p.scale, "sm")} ${esc(scaleLabel(p.scale))}</td></tr>`)
        .join("");
      html += `<h2>震度観測点（${esc(stationRows.length)}地点）</h2>
        <table class="data-table">
          <thead>
            <tr>
              <th>観測点</th>
              <th>震度</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>`;
    }

    html += `<p><a href="/quakes">地震一覧へ</a></p>
    </div>`;
    root.innerHTML = html;

    mountCanvasSlot(root.querySelector('[data-canvas-slot="report"]'), async () => {
      const { points } = await loadAndResolveQuakePoints(record);
      return buildIntensityReportCanvas(points, record);
    });
    mountCanvasSlot(root.querySelector('[data-canvas-slot="marker"]'), async () => {
      const { points } = await loadAndResolveQuakePoints(record);
      return buildIntensityMarkerCanvas(points, record);
    });
  }

  async function load() {
    if (!quakeId) {
      renderMissing();
      return;
    }
    root.innerHTML = `<p class="muted">読み込み中…</p>`;
    try {
      const list = await fetchA2sQuakes(undefined, QUAKE_LIST_LIMIT);
      if (cancelled) return;
      const found = list.find((q) => q.id === quakeId || q.ids.includes(quakeId)) ?? null;
      if (found) renderFound(found);
      else renderMissing();
    } catch {
      if (!cancelled) renderError();
    }
  }

  void load();
  return () => {
    cancelled = true;
  };
}

// ==========================================
// 🌦️ 予報くらべ（components/ForecastCompare.tsx）
// ==========================================
export function renderForecastCompare(root) {
  const SOURCE_KEYS = ["jma", ...COMPARE_MODEL_IDS];
  const DAY_FORMAT = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "numeric",
    day: "numeric",
    weekday: "short",
  });
  const dayLabel = (dayIndex, nowMs) => DAY_FORMAT.format(new Date(nowMs + dayIndex * 86_400_000));

  let data = null;
  let landed = new Set();
  let settled = false;
  let day = 0;
  let attempt = 0;
  let runSeq = 0;

  function render() {
    const anyOk = data !== null && SOURCE_KEYS.some((k) => data.sourceOk[k]);
    if (data === null) {
      root.innerHTML = `<p class="muted">読み込み中…</p>`;
      return;
    }
    if (settled && !anyOk) {
      root.innerHTML = fetchErrorHtml("天気予報を取得できませんでした。");
      wireRetry(root, () => {
        attempt += 1;
        void start();
      });
      return;
    }

    const sourceStatus = (key) => {
      if (data.sourceOk[key]) return "";
      return landed.has(key) || settled ? "（取得できませんでした）" : "（取得中）";
    };
    const cellDash = (key) => (landed.has(key) || settled ? "―" : "取得中…");

    const nowMs = Date.now();
    let rowsHtml = "";
    let region = "";
    FORECAST_CAPITALS.forEach((cap, i) => {
      if (cap.region !== region) {
        region = cap.region;
        rowsHtml += `<tr class="region-row"><td colspan="5">${esc(region)}</td></tr>`;
      }
      const jmaDay = data.jma[i]?.[day];
      let jmaCell;
      if (jmaDay) {
        jmaCell = `${esc(jmaDay.weather ?? "―")}<span class="cell-sub">${esc(tempRangeLabel(jmaDay.tMin, jmaDay.tMax))}</span><span class="cell-sub">${esc(jmaDay.popMax === null ? "降水確率 ―" : `降水確率（最大）${Math.round(jmaDay.popMax)}%`)}</span>`;
      } else {
        jmaCell = esc(cellDash("jma"));
      }
      const modelCells = COMPARE_MODEL_IDS.map((model) => {
        const modelDay = data.models[model][i]?.[day];
        if (!modelDay) return `<td>${esc(cellDash(model))}</td>`;
        const weather = modelDay.code !== null ? (WMO_WEATHER[modelDay.code] ?? "―") : "―";
        return `<td>${esc(weather)}<span class="cell-sub">${esc(tempRangeLabel(modelDay.tMin, modelDay.tMax))}</span><span class="cell-sub">${esc(popLabel(modelDay.popMax))}</span></td>`;
      }).join("");
      rowsHtml += `<tr><td>${esc(cap.city)}</td><td>${jmaCell}</td>${modelCells}</tr>`;
    });

    const reportDate = data.jmaReportDatetime ? new Date(data.jmaReportDatetime) : null;
    const dayButtons = [0, 1]
      .map(
        (d) =>
          `<button type="button" data-day="${esc(d)}" aria-pressed="${esc(day === d)}">${esc(d === 0 ? "今日" : "明日")} ${esc(dayLabel(d, nowMs))}</button>`,
      )
      .join("");
    const modelHeaders = COMPARE_MODEL_IDS.map(
      (model) => `<th>${esc(COMPARE_MODEL_LABELS[model])}${esc(sourceStatus(model))}</th>`,
    ).join("");

    root.innerHTML = `<div>
      <div class="table-tools">
        ${dayButtons}
        <span class="muted">取得: ${esc(fmtTimeJst(new Date(data.fetchedAt)))}（日本時間）</span>
      </div>
      <div class="table-scroll">
        <table class="data-table forecast-table">
          <thead>
            <tr>
              <th>地点</th>
              <th>気象庁（公式）${esc(sourceStatus("jma"))}</th>
              ${modelHeaders}
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <p class="muted">出典: 気象庁（府県天気予報${reportDate ? `、${esc(fmtTimeJst(reportDate))}発表` : ""}）/ Open-Meteo（ECMWF IFS・GFS（NOAA）・気象庁 MSM/GSM モデル）</p>
      <p class="muted">気温は最低/最高の順です。気象庁モデルは降水確率を公開していないため「降水確率 ―」と表示しています（他の情報源の値で埋めることはしません）。</p>
    </div>`;

    root.querySelectorAll("[data-day]").forEach((btn) => {
      btn.addEventListener("click", () => {
        day = Number(btn.getAttribute("data-day"));
        render();
      });
    });
  }

  async function start() {
    const run = ++runSeq;
    settled = false;
    landed = new Set();
    // 📌 新しいキャッシュがあれば即座に描き、通信を丸ごと省く
    // （再試行時は意図的にキャッシュを通らない）
    if (attempt === 0) {
      try {
        const cached = parseCompareCache(sessionStorage.getItem(COMPARE_CACHE_KEY), Date.now());
        if (cached) {
          data = cached;
          landed = new Set(SOURCE_KEYS);
          settled = true;
          render();
          return;
        }
      } catch {
        // 📌 保存先が使えない（プライベートモード等）: ライブで取得する
      }
    }
    data = null;
    render();
    const result = await fetchCompareData((partial, source) => {
      if (runSeq !== run) return;
      data = { ...partial };
      landed = new Set(landed).add(source);
      render();
    });
    if (runSeq !== run) return;
    data = result;
    settled = true;
    render();
    try {
      sessionStorage.setItem(COMPARE_CACHE_KEY, serializeCompareCache(result));
    } catch {
      // 📌 キャッシュはベストエフォートのみ
    }
  }

  void start();
  return () => {
    runSeq++;
  };
}

// ==========================================
// 📊 統計（components/StatsView.tsx）
// ==========================================
export function renderStats(root) {
  const PERIODS = [7, 30, 90];
  let days = 30;
  let records = null;
  let cancelled = false;

  function render() {
    if (records === null) {
      root.innerHTML = `<p class="muted">集計しています…</p>`;
      return;
    }
    const stats = aggregateQuakeStats(records, days);
    const periodButtons = PERIODS.map(
      (p) => `<button type="button" data-period="${esc(p)}" aria-pressed="${esc(days === p)}">過去${esc(p)}日</button>`,
    ).join("");
    const scaleRows = stats.byScale
      .map(
        (row) =>
          `<tr><td>${row.scale > 0 ? `${scaleBadge(row.scale, "sm")} ${esc(scaleLabel(row.scale))}` : "震度不明"}</td><td>${esc(row.count)}</td></tr>`,
      )
      .join("");
    const prefRows = stats.byPref.map((row) => `<tr><td>${esc(row.pref)}</td><td>${esc(row.count)}</td></tr>`).join("");
    const dayRows = stats.byDay.map((row) => `<tr><td>${esc(row.date)}</td><td>${esc(row.count)}</td></tr>`).join("");

    root.innerHTML = `<div>
      <div class="table-tools">
        ${periodButtons}
        <span class="muted">対象 ${esc(stats.total)}件</span>
      </div>
      ${stats.strongest ? `<p>期間中の最大: ${esc(stats.strongest.time)} ${esc(stats.strongest.hypocenter)} 最大震度 ${esc(scaleLabel(stats.strongest.maxScale))}</p>` : ""}
      <h2>震度別</h2>
      <table class="data-table">
        <thead>
          <tr>
            <th>最大震度</th>
            <th>件数</th>
          </tr>
        </thead>
        <tbody>${scaleRows}</tbody>
      </table>
      <h2>都道府県別（上位10件）</h2>
      <table class="data-table">
        <thead>
          <tr>
            <th>都道府県</th>
            <th>件数</th>
          </tr>
        </thead>
        <tbody>${prefRows}</tbody>
      </table>
      <h2>日別</h2>
      <table class="data-table">
        <thead>
          <tr>
            <th>日付</th>
            <th>件数</th>
          </tr>
        </thead>
        <tbody>${dayRows}</tbody>
      </table>
      <p class="muted">出典: P2P地震情報 履歴API</p>
    </div>`;

    root.querySelectorAll("[data-period]").forEach((btn) => {
      btn.addEventListener("click", () => {
        days = Number(btn.getAttribute("data-period"));
        render();
      });
    });
  }

  async function load() {
    root.innerHTML = `<p class="muted">集計しています…</p>`;
    try {
      const entries = [];
      entries.push(...(await fetchHistory(551, 5)));
      entries.push(...(await fetchHistory(552, 1)));
      entries.push(...(await fetchHistory(556, 1)));
      if (cancelled) return;
      records = entries.map(parseHistoryQuake).filter((q) => q !== null);
      render();
    } catch {
      if (cancelled) return;
      root.innerHTML = fetchErrorHtml("統計データを取得できませんでした。");
      wireRetry(root, () => {
        void load();
      });
    }
  }

  void load();
  return () => {
    cancelled = true;
  };
}

// ==========================================
// 📍 観測点テーブル（components/StationTable.tsx）
// ==========================================
// 📌 よくある応答の形から行の配列を取り出す: 配列そのまま、
// {stations: [...]}、または最初に見つかった配列値のプロパティ
function extractRows(data) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    const rec = data;
    if (Array.isArray(rec.stations)) return rec.stations;
    for (const v of Object.values(rec)) {
      if (Array.isArray(v)) return v;
    }
  }
  return [];
}

export function renderStationTable(root, url, columns) {
  const DISPLAY_CAP = 500;
  let rows = null;
  let query = "";
  let cancelled = false;

  function filteredRows() {
    if (!rows) return [];
    const q = query.trim();
    if (!q) return rows;
    return rows.filter((r) => columns.some((c) => String(r[c.key] ?? "").includes(q)));
  }

  // 📌 件数と表本体だけを更新し、入力中も検索欄のフォーカスを保つ
  // （React版は制御された入力の下で再描画していたが、結果は同じ）
  function renderBody() {
    const filtered = filteredRows();
    const countEl = root.querySelector("[data-station-count]");
    if (countEl) {
      countEl.textContent = `${filtered.length}件${filtered.length > DISPLAY_CAP ? `（上位${DISPLAY_CAP}件を表示）` : ""}`;
    }
    const tbody = root.querySelector("[data-station-body]");
    if (tbody) {
      tbody.innerHTML = filtered
        .slice(0, DISPLAY_CAP)
        .map(
          (r) =>
            `<tr>${columns
              .map((c) => `<td>${esc(r[c.key] === null || r[c.key] === undefined ? "―" : String(r[c.key]))}</td>`)
              .join("")}</tr>`,
        )
        .join("");
    }
  }

  function renderTable() {
    const header = columns.map((c) => `<th>${esc(c.label)}</th>`).join("");
    root.innerHTML = `<div>
      <div class="table-tools">
        <input type="search" placeholder="検索" aria-label="検索" />
        <span class="muted" data-station-count></span>
      </div>
      <table class="data-table">
        <thead>
          <tr>${header}</tr>
        </thead>
        <tbody data-station-body></tbody>
      </table>
    </div>`;
    const input = root.querySelector('input[type="search"]');
    if (input) {
      input.value = query;
      input.addEventListener("input", (e) => {
        query = e.target.value;
        renderBody();
      });
    }
    renderBody();
  }

  async function load() {
    root.innerHTML = `<p class="muted">読み込み中…</p>`;
    try {
      const data = await fetchJson(url, 30_000);
      if (cancelled) return;
      rows = extractRows(data);
      renderTable();
    } catch {
      if (cancelled) return;
      root.innerHTML = fetchErrorHtml("データを取得できませんでした。");
      wireRetry(root, () => {
        void load();
      });
    }
  }

  void load();
  return () => {
    cancelled = true;
  };
}

// ==========================================
// 🌡️ アメダステーブル（components/AmedasTable.tsx）
// ==========================================
export function renderAmedasTable(root) {
  let cancelled = false;

  async function load() {
    root.innerHTML = `<p class="muted">読み込み中…</p>`;
    try {
      const table = await fetchJson(AMEDAS_TABLE_URL, 30_000);
      const latestText = await fetch(AMEDAS_LATEST_URL).then((r) => (r.ok ? r.text() : ""));
      const latest = new Date(latestText.trim());
      if (Number.isNaN(latest.getTime())) throw new Error("latest_time");
      const data = await fetchJson(AMEDAS_MAP_URL(amedasTimestamp(latest)), 30_000);
      if (cancelled) return;
      const rows = buildAmedasRows(table, data);
      const body = rows
        .map(
          (r) => `<tr>
            <td>${esc(r.name)}</td>
            <td>${esc(r.temp !== null ? `${r.temp}℃` : "―")}</td>
            <td>${esc(r.humidity !== null ? `${r.humidity}%` : "―")}</td>
            <td>${esc(r.precip10 !== null ? `${r.precip10}mm` : "―")}</td>
            <td>${esc(r.windDir !== null ? WIND_DIRS[Math.round(r.windDir / 22.5) % 16] : "―")}</td>
            <td>${esc(r.wind !== null ? `${r.wind}m/s` : "―")}</td>
            <td>${esc(r.snow !== null ? `${r.snow}cm` : "―")}</td>
            <td>${esc(r.pressure !== null ? `${r.pressure}hPa` : "―")}</td>
          </tr>`,
        )
        .join("");
      root.innerHTML = `<table class="data-table">
        <thead>
          <tr>
            <th>観測所</th>
            <th>気温</th>
            <th>湿度</th>
            <th>降水量（10分）</th>
            <th>風向</th>
            <th>風速</th>
            <th>積雪</th>
            <th>海面気圧</th>
          </tr>
        </thead>
        <tbody>${body}</tbody>
      </table>`;
    } catch {
      if (!cancelled) root.innerHTML = `<p class="muted">アメダス観測データを取得できませんでした。</p>`;
    }
  }

  void load();
  return () => {
    cancelled = true;
  };
}

// ==========================================
// 🏞️ 河川テーブル（components/RiverTable.tsx）
// ==========================================
export function renderRiverTable(root) {
  let cancelled = false;

  async function load() {
    root.innerHTML = `<p class="muted">読み込み中…</p>`;
    try {
      const data = await fetchJson("/api/a2s/master/rivers", 30_000);
      if (cancelled) return;
      const rows = riverRowsOf(data) ?? [];
      if (rows.length === 0) {
        root.innerHTML = `<p class="muted">河川データがありません。</p>`;
        return;
      }
      const body = rows
        .map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.lineCount)}</td><td>${esc(r.pointCount)}</td></tr>`)
        .join("");
      root.innerHTML = `<table class="data-table">
        <thead>
          <tr>
            <th>河川名</th>
            <th>ライン数</th>
            <th>座標点数</th>
          </tr>
        </thead>
        <tbody>${body}</tbody>
      </table>`;
    } catch {
      if (cancelled) return;
      root.innerHTML = fetchErrorHtml("河川データを取得できませんでした。");
      wireRetry(root, () => {
        void load();
      });
    }
  }

  void load();
  return () => {
    cancelled = true;
  };
}
