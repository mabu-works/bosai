/* bosai — A.A.S proxy: master-data relay (Vercel Function, plain JS).
   Observation points, forecast zones, polygons and similar master data
   are aggregated by A.A.S; the browser fetches them only through this
   same-origin endpoint. Master data changes rarely, so the shared CDN
   cache is long (s-maxage=3600, stale-while-revalidate=86400) to keep
   upstream requests low. Only the dataset names in the A.A.S contract
   (api/a2s/_upstream.js MASTER_DATASETS) are relayed; anything else is
   answered 404 locally without contacting the upstream. */

import { isMasterDataset, jsonError, MASTER_CACHE_CONTROL, relayJson } from "../_upstream.js";

export async function GET(req, ctx) {
  let name = null;
  if (ctx && ctx.params) {
    const p = await ctx.params;
    if (p && typeof p.name === "string") name = p.name;
  }
  if (!name) {
    const parts = new URL(req.url).pathname.split("/").filter(Boolean);
    name = parts[parts.length - 1] ?? "";
  }
  if (!isMasterDataset(name)) {
    return jsonError(404, "unknown_master_dataset");
  }
  return relayJson(req, `/v1/master/${name}`, MASTER_CACHE_CONTROL);
}
