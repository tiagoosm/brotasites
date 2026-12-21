import { contrastRatio } from "@brotasites/schema";
import { contrastIssues } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import {
  brandColorUsage,
  createRandom,
  fitAroundBrand,
  generatePalette,
  hexToOklch,
  isExactBrandPalette,
  oklchToHex,
  type PaletteMode,
  personalities,
  personalityPalettes,
  primaryTextColor,
} from "../src/index.js";

// E57 PR 1: the client's chosen colors stay exact in every direction (docs/art-direction.md).

const named: string[][] = [
  ["#6B1E1E", "#111111", "#F2C230"], // Soldiers: military red, black, yellow
  ["#FFE500"], // pale yellow alone
  ["#000000"],
  ["#FFFFFF", "#1D4ED8"],
  ["#39FF14", "#FF00FF"], // neon
  ["#808080"], // mid gray
  ["#F7F7F7", "#E9E9E9", "#DDDDDD"], // near the light background
  ["#0A0A0A", "#141414"], // near the dark background
  ["#D7263D", "#3F8F29"], // red and green: merge under deuteranopia
  ["#B45309", "#FDE68A", "#1E3A8A"],
];

/** 90 more deterministic sets: hues around the wheel, every lightness band, 1 to 3 colors. */
function generated(): string[][] {
  const random = createRandom("e57-exact-brand");
  const sets: string[][] = [];
  for (let index = 0; sets.length < 90; index++) {
    const size = (index % 3) + 1;
    const colors: string[] = [];
    for (let k = 0; k < size; k++) {
      const l = [0.08, 0.25, 0.45, 0.62, 0.8, 0.95][(index + k) % 6] as number;
      const c = [0, 0.04, 0.12, 0.25][(index * 3 + k) % 4] as number;
      colors.push(oklchToHex({ l, c, h: random.range(0, 360) }));
    }
    sets.push(colors);
  }
  return sets;
}

const sets = [...named, ...generated()];

describe("exact brand palettes", () => {
  it("covers 100 combinations", () => {
    expect(sets).toHaveLength(100);
  });

  for (const [index, brand] of sets.entries()) {
    it(`keeps ${brand.join(" ")} exact and readable (#${index})`, () => {
      const unique = [...new Set(brand.map((hex) => hex.toUpperCase()))];
      for (const personality of personalities) {
        for (const mode of personalityPalettes[personality].modes) {
          const palette = generatePalette({
            personality,
            mode,
            random: createRandom(`${index}|${personality}|${mode}`),
            brandColors: brand,
            brandRule: "exact",
            keepBrandColor: true,
            hueShift: 0,
          });
          expect(palette.primary).toBe(unique[0]);
          if (unique[1]) expect(palette.accent).toBe(unique[1]);
          expect(contrastIssues(palette)).toEqual([]);
          expect(isExactBrandPalette(brand, palette)).toBe(true);
          for (const role of ["background", "surface", "text", "textMuted"] as const) {
            expect(hexToOklch(palette[role]).c).toBeLessThanOrEqual(0.02);
          }
          const usage = brandColorUsage(brand, palette);
          expect(usage.colors.map((color) => color.hex)).toEqual(unique);
          expect(usage.colors.map((color) => color.role)).toEqual(
            ["primary", "support", "detail"].slice(0, unique.length),
          );
          const text = primaryTextColor(palette);
          expect(contrastRatio(text, palette.background)).toBeGreaterThanOrEqual(3);
        }
      }
    });
  }
});

describe("fitAroundBrand", () => {
  const light = (palette: { background: string }) => hexToOklch(palette.background).l > 0.5;

  it("moves the background, never the brand, when the primary is pale on a light page", () => {
    const palette = generatePalette({
      personality: "acolhedor",
      mode: "light",
      random: createRandom("pale"),
      brandColors: ["#FFE500"],
      brandRule: "exact",
      keepBrandColor: true,
      hueShift: 0,
    });
    expect(palette.primary).toBe("#FFE500");
    expect(contrastRatio(palette.onPrimary, palette.primary)).toBeGreaterThanOrEqual(4.5);
    // Acolhedor has no dark mode: yellow stays a band color, the display word falls back to text.
    expect(brandColorUsage(["#FFE500"], palette).colors[0]?.usage).toBe("band");
    expect(primaryTextColor(palette)).toBe(palette.text);
  });

  it("flips a dark direction to light when black is the brand and the personality allows it", () => {
    const palette = generatePalette({
      personality: "moderno",
      mode: "dark",
      random: createRandom("black"),
      brandColors: ["#000000"],
      brandRule: "exact",
      keepBrandColor: true,
      hueShift: 0,
    });
    expect(palette.primary).toBe("#000000");
    expect(light(palette)).toBe(true);
    expect(contrastRatio(palette.primary, palette.background)).toBeGreaterThanOrEqual(3);
  });

  it("keeps a mode the client asked for, with the brand as a band", () => {
    const palette = generatePalette({
      personality: "moderno",
      mode: "dark",
      keepMode: true,
      random: createRandom("black-kept"),
      brandColors: ["#000000"],
      brandRule: "exact",
      keepBrandColor: true,
      hueShift: 0,
    });
    expect(light(palette)).toBe(false);
    expect(palette.primary).toBe("#000000");
    expect(brandColorUsage(["#000000"], palette).colors[0]?.usage).toBe("band");
  });

  it("gives white or near-black text on the primary", () => {
    const base = generatePalette({
      personality: "elegante",
      mode: "light",
      random: createRandom("on"),
    });
    for (const primary of ["#6B1E1E", "#F2C230", "#808080"]) {
      const palette = fitAroundBrand({ ...base, primary }, [primary], "light");
      expect(["#FFFFFF", "#111111", "#000000"]).toContain(palette.onPrimary);
      expect(palette.primary).toBe(primary);
    }
  });

  it("keeps a red and green pair and records that they merge for color-blind visitors", () => {
    const brand = ["#D7263D", "#3F8F29"];
    const palette = generatePalette({
      personality: "moderno",
      mode: "light",
      random: createRandom("cvd"),
      brandColors: brand,
      brandRule: "exact",
      keepBrandColor: true,
      hueShift: 0,
    });
    expect(palette.accent).toBe("#3F8F29");
    expect(brandColorUsage(brand, palette).cvdMerge).toBe(true);
  });

  it("marks a detail color under 3:1 as decorative", () => {
    const brand = ["#1D4ED8", "#0F766E", "#F7F7F7"];
    const palette = generatePalette({
      personality: "moderno",
      mode: "light",
      random: createRandom("detail"),
      brandColors: brand,
      brandRule: "exact",
      keepBrandColor: true,
      hueShift: 0,
    });
    expect(brandColorUsage(brand, palette).colors[2]).toEqual({
      hex: "#F7F7F7",
      role: "detail",
      usage: "decorative",
    });
  });

  it("is not exact when the hue moved", () => {
    const palette = generatePalette({
      personality: "moderno",
      mode: "light" as PaletteMode,
      random: createRandom("shift"),
      brandColors: ["#6B1E1E"],
      hueShift: 40,
    });
    expect(isExactBrandPalette(["#6B1E1E"], palette)).toBe(false);
  });
});
