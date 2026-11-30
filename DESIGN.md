# bosai 設計書

## 1. 概要

防災情報Webアプリ。A.A.S（Aegis Alert System）が集約した地震・EEW・津波・気象警報・台風の各イベントとマスターデータを、同一オリジンのプロキシ経由で取得して表示する。描画（地図）は Aegis Discord Bot の地図レンダラーのブラウザ移植で、Canvas に国土地理院タイルを合成する。

構成:

- `app/` — ページ（9）とプロキシ Route Handlers（4）
- `components/` — ダッシュボード、詳細・一覧、各種テーブル、地図スロット等
- `lib/a2s.ts` — A.A.S クライアント（変換・マージ・イベントストア・SSE/REST回復）
- `lib/upstream.ts` — プロキシ共通部（サーバー側のみ。トークン読取・中継）
- `lib/core.ts` — 定数と純粋ヘルパー（時刻・震度表記・天気コード等）
- `lib/map-geo.ts` / `lib/map-data.ts` / `lib/map-render.ts` — 地図の幾何・データ解決・描画
- `lib/places.ts` / `lib/weather.ts` / `lib/stats.ts` / `lib/master.ts` — 地点・天気/レーダー・統計/AMeDAS・河川

## 2. パリティ一覧（旧 v1.2.0 からの継承）

### ページ（9）
`/` ダッシュボード、`/quake?id=…` 地震詳細、`/quakes` 地震一覧（72時間）、`/stations` 震度観測点、`/tsunami-stations` 津波観測点、`/volcanoes` 火山（座標は火口代表点の注記付き）、`/rivers` 河川、`/amedas` AMeDAS、`/stats` 統計。

### プロキシ（4）
- `GET /api/a2s/events` — kind/limit/since を転送。キャッシュ `public, s-maxage=5, stale-while-revalidate=10`
- `GET /api/a2s/status` — キャッシュ `public, s-maxage=15, stale-while-revalidate=30`
- `GET /api/a2s/stream` — SSE 中継。`maxDuration=60` + `force-dynamic`、上流ボディをそのまま通過、クライアント切断時は 499
- `GET /api/a2s/master/[name]` — 許可データセットは正確に9種（stations / station-prefs / tsunami-stations / tsunami-zones / coastline / eew-polygons / volcanoes / rivers / amedas）。未知の名前は上流を呼ばず 404 `unknown_master_dataset`。キャッシュ `public, s-maxage=3600, stale-while-revalidate=86400`
- 共通規則: トークン未設定は 500 `a2s_proxy_not_configured`、上流取得失敗は 502 `a2s_upstream_unavailable`、非GETは 405、上流ステータスはそのまま通過

### 継承した振る舞い（要点）
- イベント重複判定は key + updatedAt。REST回復は30秒間隔で `since=`（最終 updatedAt）以降を古い順に適用
- SSE は `ready` フレームまで保持し、エラー時はリプレイモードに戻る
- 地震マージ: 電文種別ランク（DetailScale 4 > ScaleAndDestination/Foreign 3 > Destination 2 > ScalePrompt 1）、観測点は name→addr、prefScales を面値として代替利用、「不明」の震源名は欠落扱いで同時刻の単一名グループへ合流、同時刻で震源が30km以内のグループは融合、観測点は最大震度で統合
- EEWマージ: 新しい発表が優先、同日同時刻では予報→警報の格上げが優先。到達時刻は HH:MM に切り出し
- 津波: イベント種別が既知ランク外なら区域から再計算。マージは新しい発表優先（同点は現行維持）
- 警報: 解除（released）または空の警報集合はアクティブ集合から除去
- EEWバナー: 発表から10分以内（未来側60秒のずれ許容）。津波解除バナー: 6時間以内。`.banner[hidden]{display:none}` の防御規則も維持
- ステータス表示は最小限（`A.A.S: 接続中（EEW配信あり）` は status.eewDelivery のときのみ）。出典表記は「出典: 気象庁・P2P地震情報｜A.A.S 編集電文」で固定
- 地点: localStorage キー `bosai-places`。実測震度は地点の市区町村名で始まる非面値観測点の最大（推定はしない）。EEW予測は細分区域名の完全一致 → 同一都道府県の単一区域 → 同一都道府県の最大、の順
- 天気: Open-Meteo の `models=jma_seamless,ecmwf_ifs025` を明示。hourly/daily はモデル接尾辞付きキーのみを読む（無印キーへのフォールバック禁止）。current は接尾辞付き→無印の順（実APIの返却形に合わせた唯一の例外）。欠測は「—」。既定地点は東京（35.6812, 139.7671）
- レーダー: 国土地理院 pale タイル＋気象庁ナウキャスト重畳、640×480・ズーム7。targetTimes_N1.json の先頭エントリを使用し、タイムスタンプは UTC として解釈（JST解釈の旧バグを持ち込まない）。20分超は古い旨を表示
- 統計: P2P履歴（551×5ページ、552/556×1ページ）。震度不明の行を設けて震度別合計が総数と一致するようにする。都道府県別は1地震につき各都道府県1回まで
- AMeDAS: マスターはプロキシ経由、観測は気象庁から直接（latest_time.txt → 10分切り捨ての map スナップショット）。値は [値, フラグ] ペア。行は気温・10分降水量・風速のいずれかがある場合に残す。風向は16方位
- 地図: 6種のキャンバス生成（震度マーカー 1200×900、震度レポート 1280×720＋320pxパネル、EEW塗り分け、EEWレポート、津波沿岸線、津波レポート）。タイル欠落時はズームを下げて再試行（最大2段）、全滅時は濃紺＋緯経線グリッドのフォールバック。離島インセット（南西諸島／小笠原・伊豆諸島、330×250）。EEW塗り分けは maxZoom 11・最小スパン {lat 0.45, lon 0.55}・範囲上限なし（scaleTo=99）は斜線ハッチング。全体図は日本全域（緯度24.0–46.0／経度124.0–146.5、ズーム4）に赤い表示範囲枠
- マスターデータの正規化はラップ形（`{prefs:…}` 等）と素の形の両対応
- レイアウト: ヘッダーナビ（トップ/地震一覧/震度観測点/AMeDAS/津波観測点/火山/河川/統計）、フッター出典、themeColor `#0b1220`、タイトルテンプレート `%s | bosai`
- 河川ページは生の形状を表示せずライン数・座標点数の要約のみ

### 意図的に変えた点
- **Service Worker のキャッシュ名を `bosai-app-v3` → `bosai-app-v4`**（判断記録 #3）
- テストを旧来の61件から104件に拡充し、トークン混入スキャンを追加（判断記録 #1）
- EEW見出し文は値の構成要素（取消/警報/予報＋報数＋最終）から組み立てる形に整理（表示内容は同等）

### 持ち込まなかったもの
- 旧リポジトリの `chore/adopt-workflow` ブランチはワークフロー関連ファイルのみのコミットで、アプリ機能の差分はなし。本再構築では同等のファイルを新規作成して main に含めたため、失われるものはない

### バイナリ引き継ぎ
- `public/icons/icon-192.png`（md5 14a905cdacfbc05deae1aa16ccfc43ef）、`public/icons/icon-512.png`（md5 2621be032c4d5ff4040952360cf90fab）を旧リポジトリからそのまま引き継いだ。それ以外のファイルはすべて新規作成

## 3. 判断記録

1. **A.A.S アクセスは同一オリジンプロキシのみとし、トークン混入をテストで常時検査する。** 2026-11-27 にクライアントコードへトークンが混入しローテーションが必要になった事故を受けた恒久対策。トークンはサーバー側環境変数 `A2S_TOKEN`（クライアント名 `bosai-web`）にのみ存在し、上流ホスト名と環境変数名が現れてよいファイルは `lib/upstream.ts` と `app/api/a2s/**` に限定する。`tests/contamination.test.ts` がこの境界を走査し、違反すると CI が落ちる
2. **地図描画は外部ライブラリを使わず Canvas 自前合成とする。** 旧実装で Leaflet から移行済みの方針を継承。タイル取得失敗時のフォールバック（海色フィル／ズーム再試行／グリッド背景）まで含めて Bot 版レンダラーと同一規則にした
3. **SW キャッシュ名は v4 に上げる。** v3 のままでは切替時に旧実装のキャッシュ済みシェル（HTML）が残り得る。アセットはハッシュ付きURLのため破棄コストは小さく、再構築の切替ではクリーンな開始を優先した
4. **マスターデータは同梱せず A.A.S からプロキシ取得する。** v1.1.0 で確立した方針の継承。データの正は A.A.S 側に一元化され、サイト側の再デプロイなしに更新できる
5. **統計ページのみ P2P 履歴APIを直接使う例外を残す。** A.A.S は履歴の統計集計を提供していないため。例外であることは README とコードコメントに明記した
6. **依存は next / react / react-dom のみに抑える。** 旧実装の方針を継承し、テスト系（vitest / typescript 等）は devDependencies に限定した
7. **全ファイルを新規作成し、kit や旧コードのコピーはしない。** 統一開発ワークフローの再構築手順に従った。`.githooks` は含めない
8. **国外地震の詳細表示を国内と同じページで完結させる（2026-11-30）。** 国外電文は観測点・都道府県別震度を持たず、深さ不明・最大震度 -1・津波は "Checking" ＋コメント（PTWC 等）という形で届くため、詳細ページに発表時刻・国外地震の明示・震源座標（北緯/東経）を追加し、津波ラベル表に Checking（津波の有無は調査中）を加えてコメントも表示する。最大震度が無い場合は「震度観測なし」とする。あわせて `depthLabel` は値のみ（不明/ごく浅い/約Nkm）を返す契約に統一し、「深さ」のラベル付けは呼び出し側の責務とした（従来は不明時だけ「深さ不明」を返したため、接頭辞を付ける呼び出し側で二重表示になっていた）
9. **津波ラベル表はハブが出し得る tsunamiKind の全値を収録する（2026-11-30）。** 判断記録 #8 の対応後、同日のアリューシャン列島 M7.5 で続報により tsunamiKind が "Checking" から "NonEffective" に進んだが、`TSUNAMI_LABELS` に NonEffective が無く、詳細ページの津波の行が無言で消えた（PTWC のコメント文のみ表示）。ハブ側の値域は変換器ごとに決まっている（P2P の domesticTsunami 原文: None / Checking / NonEffective / Forecast / Warning / Advisory、DMDSS のコメント判定: None / Checking / Forecast / Warning / Advisory / Unknown、国外ソース: None / Warning / Unknown）ため、和集合の7値をテストで列挙して収録を固定する。NonEffective は気象庁の「この地震による津波の心配はありません」が確定した状態であり、表示は None と同じ「津波の心配なし」とする。なお "Watch" / "MajorWarning" は津波電文（別種別）のグレード語彙であり地震の tsunamiKind には現れないため、本表ではなく `GRADE_LABELS` 側で扱う

## 4. 未検証事項

- 実 A.A.S 応答に対する表示（この VM から本番 A.A.S への疎通確認は親側の切替時検証に委ねる）
- ブラウザ実機でのタイル取得（CORS）・SSE 長時間接続・PWA インストール
- モバイル幅レイアウト（従来からの未検証事項）
