// ==========================================
// 📡 A.A.S 代理: SSEストリームの中継
// Vercel Function の素JS。上流の /v1/stream をサーバー側のトークンで
// 開き、イベントストリームをブラウザへそのまま流す。ブラウザは
// 認証情報を持たない。関数の寿命は上限60秒で、終わるとクライアントの
// EventSource が自動で再接続し、A2S のリプレイ（`ready` フレームまで）で
// 連続性が戻るため、取りこぼしは生じない。
// ==========================================

import { getToken, jsonError, UPSTREAM_BASE } from "./_upstream.js";

// ⏱️ 関数の最大実行時間（秒）。復旧は再接続＋リプレイで行う
export const config = { maxDuration: 60 };

export async function GET(req) {
  const token = getToken();
  if (!token) {
    return jsonError(500, "a2s_proxy_not_configured");
  }

  let upstream;
  try {
    upstream = await fetch(`${UPSTREAM_BASE}/v1/stream`, {
      headers: { Authorization: `Bearer ${token}` },
      // 📌 クライアントが切断したら上流の接続も中断する
      signal: req.signal,
    });
  } catch {
    // 📌 クライアント中断時は応答側が既に消えているため、エラー本文では
    // なく空の 499 を返す
    if (req.signal?.aborted) return new Response(null, { status: 499 });
    return jsonError(502, "a2s_upstream_unavailable");
  }
  if (!upstream.ok || !upstream.body) {
    return jsonError(upstream.status || 502, "a2s_upstream_error");
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
