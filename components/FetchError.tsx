"use client";

/* bosai — FetchError: the one failure display for fetch-driven
   pages and panels. Before 判断記録 #21, several pages sat on
   「読み込み中…」 forever when their fetch failed (the fetch
   helpers throw, and the components only had a .then). The weather
   panel and AMeDAS already had the failure-plus-retry shape; this
   component is that shape, shared so every fetch surface presents
   failure the same way. */

export default function FetchError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <p className="muted">
      {message}{" "}
      <button type="button" onClick={onRetry}>
        再試行
      </button>
    </p>
  );
}
