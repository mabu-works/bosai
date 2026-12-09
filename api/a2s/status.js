// ==========================================
// 📡 A.A.S 代理: ステータスの中継
// Vercel Function の素JS。上流の /v1/status をサーバー側の
// トークンで取得する。
// ==========================================

import { relayJson } from "./_upstream.js";

export async function GET(req) {
  return relayJson(req, "/v1/status", "public, s-maxage=15, stale-while-revalidate=30");
}
