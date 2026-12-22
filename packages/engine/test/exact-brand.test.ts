import {
  brandRuleBroken,
  hexToOklch,
  MIN_PALETTE_DISTANCE,
  paletteDistance,
} from "@brotasites/catalog";
import { contrastRatio } from "@brotasites/schema";
import { contrastIssues } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import { designDistance, drawDirections, MIN_DIRECTION_DISTANCE } from "../src/index.js";
import { businesses, fixtureVariants } from "./fixtures.js";

// E57 PR 1, E59 PR 2: "Do seu jeito" keeps the chosen colors exact, "Um passo além" evolves them,
// "Outro caminho" inverts the page around one of them (docs/art-direction.md, "Brand colors").

const soldiers = ["#6B1E1E", "#111111", "#F2C230"];
const sets = [
  ["#111111"],
  ["#FFFFFF"],
  ["#FFE500"],
  ["#DC2626"],
  ["#0F766E", "#F59E0B"],
  ["#111111", "#FFFFFF"],
  soldiers,
];

describe("directions with chosen colors", () => {
  it("give each direction its own rule", () => {
    const base = businesses[0];
    if (!base) throw new Error("fixture");
    const { directions } = drawDirections(
      { ...base, brandColors: soldiers, round: 0 },
      fixtureVariants,
    );
    const [exact, evolved, contrast] = directions;
    expect(exact?.identity.palette).toMatchObject({ primary: "#6B1E1E", accent: "#111111" });
    expect(exact?.features).toMatchObject({ exactBrand: true });
    expect(exact?.features.brandRule).toBeUndefined();
    expect(evolved?.features.brandRule).toBe("evolved");
    expect(evolved?.features.exactBrand).toBeUndefined();
    expect(contrast?.features.brandRule).toBe("contrast");
    expect(contrast?.features.mode).not.toBe(exact?.features.mode);
    for (const direction of [evolved, contrast]) {
      expect(
        brandRuleBroken(
          direction?.features.brandRule ?? "exact",
          soldiers,
          direction?.identity.palette as never,
        ),
      ).toBeUndefined();
    }
  });

  it("mark nothing when the client chose no colors (the old path, and old directions)", () => {
    const base = businesses[0];
    if (!base) throw new Error("fixture");
    const { directions } = drawDirections({ ...base, brandColors: [], round: 0 }, fixtureVariants);
    for (const direction of directions) {
      expect(direction.features.exactBrand).toBeUndefined();
      expect(direction.features.brandRule).toBeUndefined();
    }
  });

  it("differ in design and in palette for every fixture with 1 to 3 colors", () => {
    businesses.forEach((business, index) => {
      const brandColors = sets[index % sets.length] as string[];
      const result = drawDirections({ ...business, brandColors, round: 0 }, fixtureVariants);
      expect(result.warnings).toEqual([]);
      const { directions } = result;
      directions.forEach((a, i) => {
        expect(contrastIssues(a.identity.palette)).toEqual([]);
        for (const b of directions.slice(i + 1)) {
          expect(designDistance(a.features, b.features)).toBeGreaterThanOrEqual(
            MIN_DIRECTION_DISTANCE,
          );
          expect(paletteDistance(a.identity.palette, b.identity.palette)).toBeGreaterThanOrEqual(
            MIN_PALETTE_DISTANCE,
          );
        }
      });
      expect(directions[0]?.identity.palette.primary).toBe(brandColors[0]);
    });
  });

  it("invert the third even when the photos ask for one mode", () => {
    const base = businesses[1];
    if (!base) throw new Error("fixture");
    const photo = {
      dominantColors: ["#222222"],
      light: "dark",
      saturation: "muted",
      orientation: "landscape",
      strong: true,
    } as const;
    const { directions } = drawDirections(
      { ...base, brandColors: ["#DC2626"], photoEvidence: [photo], round: 0 },
      fixtureVariants,
    );
    expect(directions[2]?.features.mode).not.toBe(directions[0]?.features.mode);
  });

  it("follow 'Mais escuro' on all three, still apart", () => {
    const base = businesses.find((business) => business.feelings.includes("moderno"));
    if (!base) throw new Error("fixture");
    const { directions } = drawDirections(
      { ...base, brandColors: ["#DC2626"], feedback: { reasons: ["darker"] }, round: 1 },
      fixtureVariants,
    );
    expect(directions[2]?.features.mode).toBe("dark");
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
    expect(directions[0]?.identity.palette.primary).toBe("#FFE500");
    for (const { identity } of directions) {
      const { onPrimary, primary } = identity.palette;
      expect(contrastRatio(onPrimary, primary)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("type", () => {
  it("gives each of the 3 directions its own font pair", () => {
    for (const input of businesses) {
      for (const round of [0, 1, 2]) {
        const { directions } = drawDirections({ ...input, round }, fixtureVariants);
        expect(new Set(directions.map((d) => d.identity.fontPair)).size).toBe(3);
      }
    }
  });
});
