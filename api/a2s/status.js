/* bosai — A.A.S proxy: status relay (Vercel Function, plain JS).
   Fetches the upstream /v1/status with the server-side token. */

import { relayJson } from "./_upstream.js";

export async function GET(req) {
  return relayJson(req, "/v1/status", "public, s-maxage=15, stale-while-revalidate=30");
}
