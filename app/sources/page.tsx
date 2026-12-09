/* bosai — data sources (/sources, DESIGN #27).
   The site's source credits, collected from where they already
   appear: the layout footer, the README 出典 line, the per-event
   attribution rule (lib/attribution.ts) and the per-page credits
   (AMeDAS / 統計 / 予報くらべ). No new sources are claimed. */

import type { Metadata } from "next";
import { GENERAL_SOURCE_CREDIT } from "@/lib/attribution";

export const metadata: Metadata = {
  title: "データ出典",
  description: "bosai が表示する防災情報の出典一覧",
};

export default function SourcesPage() {
  return (
    <div>
      <h1>データ出典</h1>
      <p>気象庁・P2P地震情報｜A.A.S 編集電文 ／ 地図: 国土地理院 ／ EEW区域ポリゴン: NII 気象庁防災情報XMLフォーマット・データセット（CC BY 4.0）／ 津波海岸線: Natural Earth ／ 天気予報: Open-Meteo</p>
      <h2>イベントごとの出典</h2>
      <p>{GENERAL_SOURCE_CREDIT}。国外地震では、寄与した各国機関（台湾中央気象署（CWA）／アメリカ地質調査所（USGS）／EMSC-CSEM／インドネシア気象気候地球物理庁（BMKG））をイベントごとに表示します。</p>
      <h2>ページごとの出典</h2>
      <ul>
        <li>AMeDAS: 出典: 気象庁 アメダス</li>
        <li>統計: 出典: P2P地震情報 履歴API</li>
        <li>天気予報くらべ: 出典: 気象庁（府県天気予報）/ Open-Meteo（ECMWF・GFS・気象庁モデル）</li>
        <li>地図: 国土地理院 / 天気予報: Open-Meteo（全ページのフッター表記）</li>
      </ul>
    </div>
  );
}
