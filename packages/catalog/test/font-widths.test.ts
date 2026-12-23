import { describe, expect, it } from "vitest";
import { fonts, headingWidthEm, wordWidthUnits } from "../src/index.js";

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

describe("wordWidthUnits (E60)", () => {
  it("tells a word of wide letters from one of narrow letters", () => {
    expect(wordWidthUnits("Quem")).toBeGreaterThan(4 * 1.4);
    expect(wordWidthUnits("Comum")).toBeGreaterThan(wordWidthUnits("filial"));
  });

  it("ignores accents and counts an unknown character as the widest", () => {
    expect(wordWidthUnits("Endereço")).toBe(wordWidthUnits("Endereco"));
    expect(wordWidthUnits("字")).toBe(2.3);
  });
});
