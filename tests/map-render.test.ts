/* Tests: lib/map-render.ts — the grade colour table. The canvas
   builders themselves need a browser, so only the pure table is
   pinned here; the panel/hero composition rules live in
   lib/map-geo.ts (useMagnitudeHero) and lib/regions.ts. */

import { describe, expect, it } from "vitest";
import { TSUNAMI_GRADE_COLORS } from "@/lib/map-render";
import { GRADE_LABELS, tsunamiDisplayGrade } from "@/lib/core";

describe("TSUNAMI_GRADE_COLORS", () => {
  it("covers every grade the hub can emit", () => {
    for (const grade of Object.keys(GRADE_LABELS)) {
      expect(TSUNAMI_GRADE_COLORS[grade], grade).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("gives Forecast a deliberate muted colour, not the ungraded fallback blue", () => {
    expect(TSUNAMI_GRADE_COLORS.Forecast).toBe("#78909c");
    expect(TSUNAMI_GRADE_COLORS.Forecast).not.toBe("#1e88e5");
  });

  it("keys the panel hero colour for a forecast-only event (grade Unknown, areas Forecast)", () => {
    // The healed 2026-11-30 13:00 announcement: event grade
    // "Unknown", all 31 areas Forecast. The display grade derives
    // to Forecast, and the hero colour lookup must hit the table.
    const areas = [{ name: "北海道太平洋沿岸東部", grade: "Forecast" }];
    const display = tsunamiDisplayGrade("Unknown", areas);
    expect(display).toBe("Forecast");
    expect(TSUNAMI_GRADE_COLORS[display!]).toBe("#78909c");
  });
});
