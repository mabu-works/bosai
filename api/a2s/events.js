// ==========================================
// 📡 A.A.S 代理: イベント一覧の中継
// Vercel Function の素JS。ブラウザが見るのはこの同一オリジンの
// 窓口だけで、認証情報は持たない。kind / limit / since を上流の
// /v1/events へ転送し、リクエストはサーバー側のトークンで認証する。
// ==========================================

import { relayJson } from "./_upstream.js";

export async function GET(req) {
  const url = new URL(req.url);
  const params = new URLSearchParams();
  for (const key of ["kind", "limit", "since"]) {
    const v = url.searchParams.get(key);
    if (v !== null && v !== "") params.set(key, v);
  }
  const qs = params.toString();
  return relayJson(req, `/v1/events${qs ? `?${qs}` : ""}`, "public, s-maxage=5, stale-while-revalidate=10");
}
