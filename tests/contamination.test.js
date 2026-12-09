import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
const ROOT = process.cwd();
const SOURCE_DIRS = ["js", "api"];
const TOKEN_ENV_NAME = "A2S_TOKEN";
const UPSTREAM_HOST = "a2s.taildf0a89";
function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (/\.(ts|tsx|js|mjs)$/.test(entry)) yield path;
  }
}
function isServerSide(relPath) {
  return relPath.startsWith(join("api", "a2s") + "/");
}
describe("token contamination scan", () => {
  it("the token env name appears only in server-side files", () => {
    const offenders = [];
    for (const dir of SOURCE_DIRS) {
      for (const file of walk(join(ROOT, dir))) {
        const rel = relative(ROOT, file);
        if (readFileSync(file, "utf8").includes(TOKEN_ENV_NAME) && !isServerSide(rel)) offenders.push(rel);
      }
    }
    expect(offenders).toEqual([]);
  });
  it("the upstream host appears only in api/a2s/_upstream.js", () => {
    const offenders = [];
    for (const dir of SOURCE_DIRS) {
      for (const file of walk(join(ROOT, dir))) {
        const rel = relative(ROOT, file);
        if (rel === join("api", "a2s", "_upstream.js")) continue;
        if (readFileSync(file, "utf8").includes(UPSTREAM_HOST)) offenders.push(rel);
      }
    }
    expect(offenders).toEqual([]);
  });
  it("the client base URL is the same-origin proxy path", async () => {
    const { A2S_BASE_URL } = await import("../js/lib/config.js");
    expect(A2S_BASE_URL).toBe("/api/a2s");
  });
});
