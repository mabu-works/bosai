import { describe, expect, it } from "vitest";
import { classifyRegion, regionLabel } from "../js/lib/regions.js";
describe("classifyRegion", () => {
  it("classifies the Aleutian chain as the Americas on both sides of the date line", () => {
    expect(classifyRegion(51.6, 177)).toBe("americas");
    expect(regionLabel(51.6, 177)).toBe("\u30A2\u30E1\u30EA\u30AB");
    expect(classifyRegion(52.8, 172.9)).toBe("americas");
    expect(classifyRegion(52.2, -174.2)).toBe("americas");
  });
  it("keeps Chukotka (north of lat 62) in Asia", () => {
    expect(classifyRegion(64.7, 177.5)).toBe("asia");
  });
  it("prefers the specific A.A.S ingest regions over the broad boxes", () => {
    expect(classifyRegion(53, 158.7)).toBe("kamchatka-kuril");
    expect(regionLabel(53, 158.7)).toBe("\u30AB\u30E0\u30C1\u30E3\u30C4\u30AB\u30FB\u5343\u5CF6\u5217\u5CF6");
    expect(classifyRegion(23.8, 121)).toBe("taiwan");
    expect(regionLabel(23.8, 121)).toBe("\u53F0\u6E7E");
    expect(classifyRegion(13, 122)).toBe("philippines");
    expect(classifyRegion(-2, 118)).toBe("indonesia");
  });
  it("falls back to \u305D\u306E\u4ED6 for missing or invalid coordinates", () => {
    expect(classifyRegion(null, null)).toBe("other");
    expect(classifyRegion(void 0, 139)).toBe("other");
    expect(classifyRegion(NaN, 139)).toBe("other");
    expect(regionLabel(null, null)).toBe("\u305D\u306E\u4ED6");
  });
});
