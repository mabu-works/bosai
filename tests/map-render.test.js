import { describe, expect, it } from "vitest";
import { TSUNAMI_GRADE_COLORS } from "../js/lib/map-render.js";
import { GRADE_LABELS, tsunamiDisplayGrade } from "../js/lib/core.js";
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
    const areas = [{ name: "\u5317\u6D77\u9053\u592A\u5E73\u6D0B\u6CBF\u5CB8\u6771\u90E8", grade: "Forecast" }];
    const display = tsunamiDisplayGrade("Unknown", areas);
    expect(display).toBe("Forecast");
    expect(TSUNAMI_GRADE_COLORS[display]).toBe("#78909c");
  });
});
