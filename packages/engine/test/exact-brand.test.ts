import { hexToOklch } from "@brotasites/catalog";
import { contrastRatio } from "@brotasites/schema";
import { describe, expect, it } from "vitest";
import { designDistance, drawDirections, MIN_DIRECTION_DISTANCE } from "../src/index.js";
import { businesses, fixtureVariants } from "./fixtures.js";

// E57 PR 1: the chosen colors are the same hex in the 3 directions; the directions differ by
// everything else (docs/art-direction.md, "Brand colors").

const soldiers = ["#6B1E1E", "#111111", "#F2C230"];

describe("directions with chosen colors", () => {
  it("keep the same primary and accent in all 3 directions", () => {
    const base = businesses[0];
    if (!base) throw new Error("fixture");
    const { directions } = drawDirections(
      { ...base, brandColors: soldiers, round: 0 },
      fixtureVariants,
    );
    expect(directions).toHaveLength(3);
    for (const direction of directions) {
      expect(direction.identity.palette.primary).toBe("#6B1E1E");
      expect(direction.identity.palette.accent).toBe("#111111");
      expect(direction.features.exactBrand).toBe(true);
    }
  });

  it("mark nothing when the client chose no colors (the old path, and old directions)", () => {
    const base = businesses[0];
    if (!base) throw new Error("fixture");
    const { directions } = drawDirections({ ...base, brandColors: [], round: 0 }, fixtureVariants);
    for (const direction of directions) expect(direction.features.exactBrand).toBeUndefined();
  });

  it("still differ by the minimum distance for every fixture with 1 to 3 colors", () => {
    const sets = [["#FFE500"], ["#0F766E", "#F59E0B"], soldiers];
    businesses.forEach((business, index) => {
      const brandColors = sets[index % 3] as string[];
      const result = drawDirections({ ...business, brandColors, round: 0 }, fixtureVariants);
      expect(result.warnings).toEqual([]);
      const features = result.directions.map((direction) => direction.features);
      for (let i = 0; i < features.length; i++) {
        for (let j = i + 1; j < features.length; j++) {
          const [a, b] = [features[i], features[j]];
          if (!a || !b) throw new Error("missing");
          expect(designDistance(a, b)).toBeGreaterThanOrEqual(MIN_DIRECTION_DISTANCE);
        }
      }
      for (const direction of result.directions) {
        expect(direction.identity.palette.primary).toBe((brandColors[0] as string).toUpperCase());
      }
    });
  });

  it("move the hue only when the client chose no colors", () => {
    const base = businesses.find((business) => business.brandColors.length === 0);
    if (!base) throw new Error("fixture");
    const withLogo = { ...base, extractedBrandColors: ["#1D4ED8"], round: 0 };
    const { directions } = drawDirections(withLogo, fixtureVariants);
    const hues = directions.map((d) => Math.round(hexToOklch(d.identity.palette.primary).h));
    expect(new Set(hues).size).toBeGreaterThan(1);
  });

  it("keep the brand readable or fall back to a band", () => {
    const base = businesses[1];
    if (!base) throw new Error("fixture");
    const { directions } = drawDirections(
      { ...base, brandColors: ["#FFE500"], round: 0 },
      fixtureVariants,
    );
    for (const direction of directions) {
      const palette = direction.identity.palette;
      expect(palette.primary).toBe("#FFE500");
      expect(contrastRatio(palette.onPrimary, palette.primary)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
