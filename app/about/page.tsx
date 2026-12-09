/* bosai — about this site (/about, DESIGN #27).
   Assembled only from the site's own existing descriptions:
   the layout metadata description, the README overview and the
   README data-flow / page list. No new claims are added. */

import type { Metadata } from "next";
import Link from "next/link";
import { KIND_PAGES, kindPageHref } from "@/lib/kind-pages";

export const metadata: Metadata = {
  title: "このサイトについて",
  description: "bosai（防災情報サイト）の概要とデータの流れ",
};

export default function AboutPage() {
  return (
    <div>
      <h1>このサイトについて</h1>
      <p>
        bosai は、地震・津波・緊急地震速報（EEW）・気象警報・台風・避難情報など、A.A.S が保持する全27種別と天気をまとめて表示する防災情報Webアプリです。データは
        A.A.S（Aegis Alert Service）から取得し、ブラウザは同一オリジンのプロキシ（<code>/api/a2s/*</code>
        ）経由でのみ A.A.S と通信します（アクセストークンはサーバー側の環境変数にのみ存在し、クライアントコードには含まれません）。
      </p>
      <h2>データの流れ</h2>
      <p>
        ブラウザ → 同一オリジン <code>/api/a2s/*</code>（Route Handlers がサーバー側環境変数のトークンを付与）→ A.A.S
        公開API。イベントは SSE（<code>/api/a2s/stream</code>、関数上限60秒＋再接続時のリプレイで復旧）と30秒ごとのREST回復取得で維持します。地図タイルは国土地理院、雨雲は気象庁ナウキャスト、天気は
        Open-Meteo からブラウザが直接取得します。
      </p>
      <h2>種別ごとの詳細ページ</h2>
      <p>ダッシュボードに表示する全27種別には、それぞれ詳細ページがあります。</p>
      <ul className="kind-index">
        {KIND_PAGES.map((p) => (
          <li key={p.slug}>
            <Link href={kindPageHref(p)}>{p.label}</Link>
          </li>
        ))}
      </ul>
      <h2>その他のページ</h2>
      <ul>
        <li>
          <Link href="/quakes">地震一覧</Link>: 過去72時間の地震（A.A.Sの保持期間）
        </li>
        <li>
          <Link href="/stations">震度観測点</Link> / <Link href="/tsunami-stations">津波観測点</Link> / <Link href="/volcanoes">火山</Link> /{" "}
          <Link href="/rivers">河川</Link>: マスターデータ参照
        </li>
        <li>
          <Link href="/amedas">AMeDAS</Link>: 最新観測（気象庁データを直接取得）
        </li>
        <li>
          <Link href="/forecast">天気予報くらべ</Link>:
          47都道府県庁所在地の予報を、気象庁の公式予報と3つの数値予報モデル（ECMWF・GFS・気象庁モデル）で突き合わせる比較表
        </li>
        <li>
          <Link href="/stats">統計</Link>: P2P地震情報の履歴APIから過去7／30／90日の震度別・都道府県別・日別件数を集計（このページのみ A.A.S を経由しません）
        </li>
        <li>
          <Link href="/sources">データ出典</Link>: 情報源の一覧
        </li>
      </ul>
    </div>
  );
}
