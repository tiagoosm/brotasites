import { describe, expect, it } from "vitest";
import { fonts, headingWidthEm } from "../src/index.js";

describe("headingWidthEm", () => {
  it("knows the measured width of every catalog font", () => {
    for (const font of fonts) {
      const width = headingWidthEm(font.id);
      expect(width, font.id).toBeGreaterThan(0.3);
      expect(width, font.id).toBeLessThan(1);
    }
  });

  it("tells a wide display font from a regular one", () => {
    expect(headingWidthEm("syne")).toBeGreaterThan(0.8);
    expect(headingWidthEm("manrope")).toBeLessThan(0.5);
  });
});
