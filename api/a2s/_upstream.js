// ==========================================
// 🔐 A.A.S 代理の上流設定
// 上流の基底URL、サーバー側トークンの取得、マスターデータセットの
// 一覧とキャッシュ方針、JSON中継の共通部品を、代理Functions全体で
// 共有する。
// ==========================================

const UPSTREAM_BASE = "https://a2s.taildf0a89.ts.net";
const MASTER_DATASETS = [
  "stations",
  "station-prefs",
  "tsunami-stations",
  "tsunami-zones",
  "coastline",
  "eew-polygons",
  "volcanoes",
  "rivers",
  "amedas",
];
function isMasterDataset(name) {
  return MASTER_DATASETS.includes(name);
}
const MASTER_CACHE_CONTROL = "public, s-maxage=3600, stale-while-revalidate=86400";
function getToken(env = process.env) {
  const t = env?.A2S_TOKEN;
  return typeof t === "string" && t.length > 0 ? t : null;
}
function jsonError(status, error) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
async function relayJson(req, upstreamPath, cacheControl) {
  if (req.method !== "GET") {
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET" } });
  }
  const token = getToken();
  if (!token) {
    return jsonError(500, "a2s_proxy_not_configured");
  }
  let upstream;
  try {
    upstream = await fetch(`${UPSTREAM_BASE}${upstreamPath}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return jsonError(502, "a2s_upstream_unavailable");
  }
  const body = await upstream.text();
  return new Response(body, {
    status: upstream.status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": cacheControl },
  });
}
export { MASTER_CACHE_CONTROL, MASTER_DATASETS, UPSTREAM_BASE, getToken, isMasterDataset, jsonError, relayJson };
