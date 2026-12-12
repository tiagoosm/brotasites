import { contrastIssues } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import {
  createRandom,
  cvdIssues,
  enforceContrast,
  generatePalette,
  harmonies,
  hexToOklch,
  personalities,
} from "../src/index.js";

// E56 PR 6a: color harmonies, and every palette legible for a color-blind visitor.

const base = {
  background: "#FFFFFF",
  surface: "#F4F4F4",
  text: "#1A1A1A",
  textMuted: "#555555",
  onPrimary: "#FFFFFF",
};

describe("color blindness", () => {
  it("flags a red primary and a green accent of the same lightness", () => {
    const palette = { ...base, primary: "#CA5747", accent: "#4F9B3E" };
    expect(cvdIssues(palette).join(" ")).toMatch(/deuteranopia/);
  });

  it("accepts a dark primary with a light accent", () => {
    const palette = { ...base, primary: "#1D3557", accent: "#E9C46A" };
    expect(cvdIssues(palette)).toEqual([]);
  });

  it("gives every generated palette AA and CVD legibility", () => {
    const brands = [undefined, "#808080", "#C0392B", "#2E7D32", "#16A34A", "#E11D48"];
    let checked = 0;
    for (let seed = 0; seed < 250; seed++) {
      for (const personality of personalities) {
        for (const brand of brands) {
          const harmony = harmonies[seed % harmonies.length];
          const palette = generatePalette({
            personality,
            random: createRandom(`cvd-${seed}`),
            brandColors: brand ? [brand] : undefined,
            keepBrandColor: seed % 3 === 0,
            hueShift: seed % 4 === 0 ? 40 : 0,
            mode: seed % 2 === 0 ? "dark" : "light",
            harmony,
          });
          expect(contrastIssues(palette), `${personality} ${brand} ${seed}`).toEqual([]);
          expect(cvdIssues(palette), `${personality} ${brand} ${seed} ${harmony}`).toEqual([]);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(2000);
    // ~0.5 s alone, but CI runs every package at once and it has hit the 5 s default there.
  }, 30_000);

  it("keeps a palette that already passes", () => {
    const palette = enforceContrast({ ...base, primary: "#1D3557", accent: "#B7791F" });
    expect(cvdIssues(palette)).toEqual([]);
  });
});

describe("harmonies", () => {
  it("puts a complementary accent across the wheel from the primary", () => {
    const palette = generatePalette({
      personality: "ousado",
      random: createRandom("harmony"),
      brandColors: ["#1D4ED8"],
      harmony: "complementar",
    });
    const primary = hexToOklch(palette.primary).h;
    const accent = hexToOklch(palette.accent).h;
    const gap = Math.abs(((((accent - primary) % 360) + 540) % 360) - 180);
    expect(gap).toBeGreaterThan(180 - 35);
  });
});

describe("fixCvd's last resort (review)", () => {
  it("never makes a palette worse, and leaves a primary/background merge alone", async () => {
    const { fixCvd } = await import("../src/palette.js");
    const grey = {
      background: "#808080",
      surface: "#8A8A8A",
      text: "#111111",
      textMuted: "#222222",
      primary: "#858585",
      onPrimary: "#111111",
      accent: "#878787",
    };
    const fixed = fixCvd(grey);
    const accentIssues = (p: typeof grey) =>
      cvdIssues(p).filter((issue) => issue.startsWith("primary and accent")).length;
    expect(accentIssues(fixed)).toBeLessThanOrEqual(accentIssues(grey));
    expect(fixed.primary).toBe(grey.primary);
    expect(fixed.background).toBe(grey.background);
  });
});
