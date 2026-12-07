/* bosai — multi-source forecast comparison (天気予報くらべ). */

import type { Metadata } from "next";
import ForecastCompare from "@/components/ForecastCompare";

export const metadata: Metadata = {
  title: "天気予報くらべ",
  description:
    "47都道府県庁所在地の天気予報を、気象庁の公式予報と3つの数値予報モデル（ECMWF・GFS・気象庁モデル）で突き合わせて表示する比較表",
};

export default function ForecastPage() {
  return (
    <div>
      <h1>天気予報くらべ</h1>
      <p className="muted">
        47都道府県庁所在地について、気象庁の公式予報と数値予報モデル（ECMWF・GFS・気象庁モデル）の予報を並べた比較表です。情報源ごとに食い違いがある場合は、そのまま並べて表示します。
      </p>
      <ForecastCompare />
    </div>
  );
}
