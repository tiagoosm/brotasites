import { contrastRatio } from "@brotasites/schema";
import { contrastIssues, type Palette } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import {
  type BrandRule,
  brandRuleBroken,
  createRandom,
  cvdIssues,
  generatePalette,
  hexToOklch,
  MIN_PALETTE_DISTANCE,
  type PaletteMode,
  pageMode,
  paletteDistance,
  personalities,
} from "../src/index.js";

// E59 PR 2 (docs/art-direction.md, "Brand colors"): the same chosen colors give three palettes
// that look different, each holding the brand in its own way.

const brands: string[][] = [
  ["#111111"],
  ["#000000"],
  ["#FFFFFF"],
  ["#808080"],
  ["#FFE500"],
  ["#CA8A04"],
  ["#DC2626"],
  ["#6B21A8"],
  ["#0F766E"],
  ["#1D4ED8"],
  ["#F9A8D4"],
  ["#111111", "#FFFFFF"],
  ["#DC2626", "#FFFFFF"],
  ["#111111", "#FFE500"],
  ["#DC2626", "#16A34A"],
  ["#2563EB", "#F59E0B"],
  ["#B45309", "#78350F"],
  ["#6B1E1E", "#111111", "#F2C230"],
  ["#FFFFFF", "#111111", "#DC2626"],
  ["#FFE500", "#DC2626", "#1D4ED8"],
];

const draw = (
  brandRule: BrandRule,
  brandColors: string[],
  personality: (typeof personalities)[number],
  mode: PaletteMode,
  { seed = "", ...extra }: { keepMode?: boolean; apartFrom?: Palette[]; seed?: string } = {},
) =>
  generatePalette({
    personality,
    random: createRandom(`${brandColors.join()}|${personality}|${brandRule}${seed}`),
    mode,
    brandColors,
    brandRule,
    ...extra,
  });

const three = (brand: string[], i: number): [Palette, Palette, Palette] => {
  const at = (k: number) => personalities[(i + k) % personalities.length] ?? "moderno";
  const exact = draw("exact", brand, at(0), "light");
  const first = pageMode(exact.background);
  return [
    exact,
    draw("evolved", brand, at(1), first),
    draw("contrast", brand, at(2), first === "light" ? "dark" : "light"),
  ];
};

const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

describe.each(brands.map((brand) => [brand.join(" "), brand] as const))("%s", (_name, brand) => {
  const sets = personalities.map((_, i) => three(brand, i));

  it("gives three palettes at least MIN_PALETTE_DISTANCE apart", () => {
    for (const [a, b, c] of sets) {
      expect(paletteDistance(a, b)).toBeGreaterThanOrEqual(MIN_PALETTE_DISTANCE);
      expect(paletteDistance(a, c)).toBeGreaterThanOrEqual(MIN_PALETTE_DISTANCE);
      expect(paletteDistance(b, c)).toBeGreaterThanOrEqual(MIN_PALETTE_DISTANCE);
    }
  });

  it("keeps AA on all three", () => {
    for (const palettes of sets) {
      for (const palette of palettes) expect(contrastIssues(palette)).toEqual([]);
    }
  });

  it("evolves the first color without losing its hue", () => {
    for (const [, evolved] of sets) {
      const lead = hexToOklch(brand[0] as string);
      const primary = hexToOklch(evolved.primary);
      if (lead.c < 0.02) expect(primary.c).toBeLessThanOrEqual(0.05);
      else expect(hueGap(lead.h, primary.h)).toBeLessThanOrEqual(15);
      expect(evolved.primary).not.toBe(brand[0]);
      expect(contrastRatio(evolved.primary, evolved.background)).toBeGreaterThanOrEqual(3);
      expect(brandRuleBroken("evolved", brand, evolved)).toBeUndefined();
    }
  });

  it("puts a chosen color, exact and visible, on the opposite mode", () => {
    for (const [exact, , contrast] of sets) {
      expect(pageMode(contrast.background)).not.toBe(pageMode(exact.background));
      expect([contrast.primary, contrast.background].some((hex) => brand.includes(hex))).toBe(true);
      expect(contrastRatio(contrast.primary, contrast.background)).toBeGreaterThanOrEqual(3);
      expect(brandRuleBroken("contrast", brand, contrast)).toBeUndefined();
    }
  });
});

describe("hard color sets", () => {
  // The other two palettes of the round are given: the contrast one stands apart from both.
  it.each([
    ["#FF0000", "light"],
    ["#FF0000", "dark"],
    ["#FFE500", "light"],
    ["#F5F5DC #777777 #C522A2", undefined],
  ] as const)("%s, asked for %s: the third stands apart from the first two", (colors, forced) => {
    const brand = colors.split(" ");
    personalities.forEach((_, i) => {
      const at = (k: number) => personalities[(i + k) % personalities.length] ?? "moderno";
      const extra = forced ? { keepMode: true } : {};
      const exact = draw("exact", brand, at(0), forced ?? "light", extra);
      const first = pageMode(exact.background);
      const evolved = draw("evolved", brand, at(1), forced ?? first, extra);
      const mode = forced ?? (first === "light" ? "dark" : "light");
      const third = draw("contrast", brand, at(2), mode, {
        ...extra,
        apartFrom: [exact, evolved],
      });
      expect(paletteDistance(third, exact)).toBeGreaterThanOrEqual(MIN_PALETTE_DISTANCE);
      expect(paletteDistance(third, evolved)).toBeGreaterThanOrEqual(MIN_PALETTE_DISTANCE);
    });
  });

  it("keeps the forced third readable for a color-blind reader", () => {
    for (const personality of personalities) {
      const palette = draw("contrast", ["#B3031A"], personality, "light", { keepMode: true });
      expect(cvdIssues(palette).filter((i) => i.startsWith("primary and accent"))).toEqual([]);
    }
  });

  it("evolves a color that is almost gray within its rule", () => {
    for (const personality of personalities) {
      for (const color of ["#B8C4CF", "#C4B8B0", "#5A6470"]) {
        for (let n = 0; n < 20; n++) {
          const palette = draw("evolved", [color], personality, "light", { seed: `${n}` });
          expect(brandRuleBroken("evolved", [color], palette)).toBeUndefined();
        }
      }
    }
  });
});

describe("a black, white or gray brand", () => {
  it("never gets a pink page: its neutrals are stone or slate", () => {
    for (const personality of personalities) {
      for (const lead of ["#111111", "#FFFFFF", "#808080"]) {
        for (const rule of ["evolved", "contrast"] as const) {
          for (const mode of ["light", "dark"] as const) {
            const page = hexToOklch(draw(rule, [lead], personality, mode).background);
            if (page.c > 0.005) expect(hueGap(page.h, 0)).toBeGreaterThan(45);
          }
        }
      }
    }
  });
});

describe("contrast", () => {
  it("uses two chosen colors as page and button when they read together", () => {
    const palette = draw("contrast", ["#6B1E1E", "#111111", "#F2C230"], "elegante", "dark");
    expect(palette.background).toBe("#6B1E1E");
    expect(palette.primary).toBe("#F2C230");
  });

  it("makes the page itself the color when it cannot be a button there", () => {
    expect(draw("contrast", ["#FFE500"], "elegante", "light").background).toBe("#FFE500");
    expect(draw("contrast", ["#6B21A8"], "acolhedor", "dark").background).toBe("#6B21A8");
  });

  it("still differs from the exact one when the client forced one mode", () => {
    for (const mode of ["light", "dark"] as const) {
      for (const brand of brands) {
        const exact = draw("exact", brand, "moderno", mode, { keepMode: true });
        const contrast = draw("contrast", brand, "ousado", mode, { keepMode: true });
        expect(pageMode(contrast.background)).toBe(mode);
        expect(contrastIssues(contrast)).toEqual([]);
        expect(paletteDistance(exact, contrast)).toBeGreaterThanOrEqual(MIN_PALETTE_DISTANCE);
      }
    }
  });
});

describe("brandRuleBroken", () => {
  it("names a lost hue and a missing color", () => {
    const evolved = draw("evolved", ["#DC2626"], "moderno", "light");
    expect(brandRuleBroken("evolved", ["#1D4ED8"], evolved)).toContain("#1D4ED8");
    const contrast = draw("contrast", ["#DC2626"], "moderno", "dark");
    expect(brandRuleBroken("contrast", ["#1D4ED8"], contrast)).toContain("#1D4ED8");
  });
});
