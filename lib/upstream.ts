/* bosai — shared parts of the A.A.S (A2S) proxy. SERVER SIDE ONLY.
   The access token lives exclusively in the A2S_TOKEN environment
   variable on the host. Its value must never be written to a response,
   a log, or any client-visible artifact. Only Route Handlers may import
   this module. */

export const UPSTREAM_BASE = "https://a2s.taildf0a89.ts.net";

// 📋 Master-data datasets the proxy will relay (from the sets in the
// A.A.S contract for /v1/master/<name>). Anything else is refused locally.
// 📌 `forecast-compare` (調査項目 B-3, DESIGN #27) is the runtime
// reference data behind the /forecast page, relayed on the same
// terms as the static master datasets below.
// 📌 Eight datasets are deliberately NOT relayed
// (family unification stage 3, DESIGN #16): municipalities,
// primary-areas, municipality-polygons, prefectures, world-countries,
// world-regions, taiwan-admin and aegis-boundaries exist to feed map
// fills and boundary displays (warning primary-area fills and
// sediment / evacuation municipality fills in the bot's report
// maps). bosai has no map surface for
// those kinds — its warning / sediment / evacuation displays are
// list renderings of event fields the hub already carries
// (prefName / areaName / cityName / districts) — so no bosai display
// consumes them. If a fill map is ever added for those kinds, add
// the datasets here in the same change.
export const MASTER_DATASETS = [
  "stations",
  "station-prefs",
  "tsunami-stations",
  "tsunami-zones",
  "coastline",
  "eew-polygons",
  "volcanoes",
  "rivers",
  "amedas",
  "forecast-compare",
] as const;

export type MasterDataset = (typeof MASTER_DATASETS)[number];

export function isMasterDataset(name: string): name is MasterDataset {
  return (MASTER_DATASETS as readonly string[]).includes(name);
}

// 🗃️ Master data changes rarely, so it gets a long shared cache.
export const MASTER_CACHE_CONTROL = "public, s-maxage=3600, stale-while-revalidate=86400";

// forecast-compare is the one exception: the hub refreshes it every
// 30 minutes, so it gets a short cache aligned with the hub's own
// Cache-Control for this dataset. The long master cache above would
// let the /forecast page show a snapshot about an hour old.
export const FORECAST_COMPARE_CACHE_CONTROL = "public, max-age=300, s-maxage=300, stale-while-revalidate=300";

// 🔑 Read the token from the environment (null when unset or empty).
export function getToken(env: Record<string, string | undefined> = process.env): string | null {
  const t = env?.A2S_TOKEN;
  return typeof t === "string" && t.length > 0 ? t : null;
}

// 📤 JSON error response, never cached.
export function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

// 📥 Fetch an upstream JSON endpoint with the token attached and pass the
// status and body through unchanged. The caller picks the shared CDN
// cache directive: short caches keep every visitor from consuming the
// upstream per-token rate limit (60 requests/minute) individually.
export async function relayJson(req: Request, upstreamPath: string, cacheControl: string): Promise<Response> {
  if (req.method !== "GET") {
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET" } });
  }
  const token = getToken();
  if (!token) {
    return jsonError(500, "a2s_proxy_not_configured");
  }
  let upstream: Response;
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
