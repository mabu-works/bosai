/* Tests: lib/regions.ts — foreign-quake region classification.
   The box table is shared with aegis-bot / global-aegis-bot; the
   pins below mirror the bot's, including the date-line rule. */

import { describe, expect, it } from "vitest";
import { classifyRegion, regionLabel } from "@/lib/regions";

describe("classifyRegion", () => {
  it("classifies the Aleutian chain as the Americas on both sides of the date line", () => {
    // Rat Islands (the 2026-11-30 M7.5 epicentre): positive longitude.
    expect(classifyRegion(51.6, 177.0)).toBe("americas");
    expect(regionLabel(51.6, 177.0)).toBe("アメリカ");
    // Attu (Near Islands) and Andreanof (negative longitude).
    expect(classifyRegion(52.8, 172.9)).toBe("americas");
    expect(classifyRegion(52.2, -174.2)).toBe("americas");
  });

  it("keeps Chukotka (north of lat 62) in Asia", () => {
    expect(classifyRegion(64.7, 177.5)).toBe("asia");
  });

  it("prefers the specific A.A.S ingest regions over the broad boxes", () => {
    expect(classifyRegion(53.0, 158.7)).toBe("kamchatka-kuril");
    expect(regionLabel(53.0, 158.7)).toBe("カムチャツカ・千島列島");
    expect(classifyRegion(23.8, 121.0)).toBe("taiwan");
    expect(regionLabel(23.8, 121.0)).toBe("台湾");
    expect(classifyRegion(13.0, 122.0)).toBe("philippines");
    expect(classifyRegion(-2.0, 118.0)).toBe("indonesia");
  });

  it("falls back to その他 for missing or invalid coordinates", () => {
    expect(classifyRegion(null, null)).toBe("other");
    expect(classifyRegion(undefined, 139)).toBe("other");
    expect(classifyRegion(NaN, 139)).toBe("other");
    expect(regionLabel(null, null)).toBe("その他");
  });
});
