import { contrastRatio } from "@brotasites/schema";
import { contrastIssues } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import {
  climateIds,
  climates,
  createRandom,
  cvdIssues,
  generatePalette,
  harmonies,
  hexToOklch,
  personalities,
} from "../src/index.js";

// E62 PR 2: the pages a personality may have when the client chose no color.

const everyClimate = personalities.flatMap((personality) =>
  climates[personality].map((climate) => ({ personality, climate })),
);
const pageOf = (id: string) => {
  const found = everyClimate.find((item) => item.climate.id === id);
  if (!found) throw new Error(id);
  return hexToOklch(
    generatePalette({ ...found, random: createRandom("page"), mode: found.climate.mode })
      .background,
  );
};

describe("color climates", () => {
  it("gives each personality at least 3, light and dark, with ids of their own", () => {
    for (const personality of personalities) {
      const list = climates[personality];
      expect(list.length, personality).toBeGreaterThanOrEqual(3);
      expect(new Set(list.map((c) => c.mode)), personality).toEqual(new Set(["light", "dark"]));
    }
    expect(new Set(climateIds).size).toBe(climateIds.length);
  });

  it("gives acolhedor pages that are not cream, and robusto cool ones", () => {
    const warmPaper = (id: string) => {
      const { l, c, h } = pageOf(id);
      return l > 0.9 && c > 0.005 && h > 50 && h < 115;
    };
    expect(climates.acolhedor.filter((c) => !warmPaper(c.id)).length).toBeGreaterThanOrEqual(3);
    const cool = climates.robusto.filter((c) => {
      const { h } = pageOf(c.id);
      return h > 130 && h < 290;
    });
    expect(cool.length).toBeGreaterThanOrEqual(2);
  });

  it("never gives robusto or moderno a pink button on a dark page", () => {
    for (const climate of [...climates.robusto, ...climates.moderno]) {
      // The near-black recipes from before E62 are saturated enough to stay red.
      if (climate.mode === "light" || climate.recipe.primary.l < 0.75) continue;
      for (const [from] of climate.hues) expect(from, climate.id).toBeGreaterThanOrEqual(40);
    }
  });

  it.each(everyClimate)("$climate.id passes AA and reads for a color-blind visitor", (item) => {
    for (const brand of [undefined, "#C0392B", "#16A34A", "#1D4ED8", "#FDE047", "#808080"]) {
      for (let seed = 0; seed < 60; seed++) {
        const palette = generatePalette({
          ...item,
          mode: item.climate.mode,
          random: createRandom(`${item.climate.id}|${seed}`),
          brandColors: brand ? [brand] : [],
          keepBrandColor: seed % 2 === 0,
          hueShift: seed % 3 === 0 ? 40 : 0,
          harmony: harmonies[seed % harmonies.length],
        });
        const where = `${brand} ${seed} ${JSON.stringify(palette)}`;
        expect(contrastIssues(palette), where).toEqual([]);
        expect(cvdIssues(palette), where).toEqual([]);
        expect(contrastRatio(palette.primary, palette.background), where).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
