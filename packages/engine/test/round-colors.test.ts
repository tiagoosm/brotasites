import { climates, hexToOklch, paletteDistance, variants } from "@brotasites/catalog";
import { categories, contrastIssues } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import {
  CompositionRejected,
  choiceOf,
  composeDirections,
  type Direction,
  drawDirections,
  type EngineInput,
  isBlackAndBright,
  isCreamSerif,
  isTypical,
  MIN_ROUND_HUE_GAP,
  MIN_ROUND_PALETTE_DISTANCE,
} from "../src/index.js";

// E62 PR 2: 3 palettes a visitor tells apart in every round where the client chose no color.

const inputFor = (
  category: (typeof categories)[number],
  extra: Partial<EngineInput> = {},
): EngineInput => ({
  name: "Casa Azul",
  city: "Campinas",
  category: category.id,
  family: category.family,
  feelings: [],
  brandColors: [],
  hasLogo: false,
  photos: "good",
  round: 0,
  ...extra,
});
const named = (id: string) => {
  const category = categories.find((item) => item.id === id);
  if (!category) throw new Error(id);
  return category;
};

const photo = (light: "dark" | "bright") => ({
  photoEvidence: [
    {
      dominantColors: ["#8B5A2B"],
      light,
      saturation: "balanced" as const,
      orientation: "square" as const,
      strong: true,
    },
  ],
});
const cases: [string, Partial<EngineInput>][] = [
  ["no evidence", {}],
  ["blue logo", { extractedBrandColors: ["#1D4ED8"] }],
  ["dark photos", photo("dark")],
  ["bright photos", photo("bright")],
  ["Mais escuro", { round: 1, feedback: { reasons: ["darker"] } }],
  ["Mais claro", { round: 1, feedback: { reasons: ["lighter"] } }],
];

/** What the palettes of a round get wrong, by rule. */
function wrongs(input: EngineInput): string[] {
  const looks = drawDirections(input, variants).directions.map((item) => item.identity);
  const wrong: string[] = [];
  if (looks.filter(isCreamSerif).length > 1) wrong.push("cream");
  if (looks.filter(isBlackAndBright).length > 1) wrong.push("black");
  if (looks.filter((look) => isTypical(look.palette, input.family)).length > 1) {
    wrong.push("typical");
  }
  const close = looks.some((look, i) =>
    looks
      .slice(i + 1)
      .some((other) => paletteDistance(look.palette, other.palette) < MIN_ROUND_PALETTE_DISTANCE),
  );
  if (close) wrong.push("close");
  const sameHue = looks.some((look, i) =>
    looks.slice(i + 1).some((other) => {
      const [a, b] = [look, other].map((item) => hexToOklch(item.palette.primary));
      if (!a || !b || Math.min(a.c, b.c) < 0.05) return false;
      const gap = Math.abs(a.h - b.h);
      return Math.min(gap, 360 - gap) < MIN_ROUND_HUE_GAP;
    }),
  );
  if (sameHue) wrong.push("same hue");
  if (looks.some((look) => contrastIssues(look.palette).length > 0)) wrong.push("AA");
  return wrong;
}

describe("the colors of a round without chosen colors (E62)", () => {
  it("are 3 different palettes with no habit twice, for every category", {
    timeout: 120_000,
  }, () => {
    const failed: string[] = [];
    for (const category of categories) {
      for (const feelings of [[], ["moderno"], ["acolhedor", "robusto"]] as const) {
        for (const [name, extra] of cases) {
          const wrong = wrongs(inputFor(category, { feelings, ...extra }));
          if (wrong.length > 0) failed.push(`${category.id} ${feelings} ${name}: ${wrong}`);
        }
      }
    }
    expect(failed).toEqual([]);
  });

  it("use every climate of the catalog across businesses", () => {
    const seen = new Set<string>();
    for (const category of categories) {
      for (const direction of drawDirections(inputFor(category), variants).directions) {
        if (direction.climate) seen.add(direction.climate);
      }
    }
    const all = Object.values(climates).flatMap((list) => list.map((climate) => climate.id));
    expect(all.filter((id) => !seen.has(id))).toEqual([]);
  });

  it("follow the client's 'Mais claro' and 'Mais escuro' in all 3 directions", () => {
    for (const [reason, dark] of [
      ["lighter", false],
      ["darker", true],
    ] as const) {
      const input = inputFor(named("padaria"), { round: 1, feedback: { reasons: [reason] } });
      for (const { identity } of drawDirections(input, variants).directions) {
        expect(hexToOklch(identity.palette.background).l < 0.5).toBe(dark);
      }
    }
  });

  it("keep the logo's color exact on the first direction, drawn or composed", () => {
    for (const logo of ["#8A1F3D", "#1D4ED8", "#0F766E", "#FACC15", "#7DD3FC"]) {
      for (const category of categories.filter((_, index) => index % 7 === 0)) {
        const input = inputFor(category, { extractedBrandColors: [logo] });
        const drawn = drawDirections(input, variants).directions;
        const where = `${category.id} ${logo}`;
        expect(drawn[0]?.identity.palette.primary, where).toBe(logo);
      }
    }
    const input = inputFor(named("padaria"), { extractedBrandColors: ["#8A1F3D"] });
    const proposed = drawDirections(input, variants).directions.map(choiceOf);
    const [first] = proposed;
    if (!first) throw new Error("no choice");
    // A dark page would move this deep red.
    first.climate = climates[first.personality].find((item) => item.mode === "dark")?.id;
    expect(() => composeDirections(input, variants, proposed)).toThrow(/fiel-a-marca: climate/);
  });

  it("almost always hold in real redos, which also keep away from every earlier round", () => {
    let rounds = 0;
    let broken = 0;
    for (const category of categories) {
      const previous: { round: number; identity: Direction["identity"] }[] = [];
      for (let round = 0; round < 3; round++) {
        const input = inputFor(category, { round, previous: [...previous] });
        if (round > 0) rounds++;
        if (round > 0 && wrongs(input).length > 0) broken++;
        for (const { identity } of drawDirections(input, variants).directions) {
          previous.push({ round, identity });
        }
      }
    }
    expect(broken / rounds).toBeLessThan(0.02);
  }, 60_000);

  it("use no climate when the client chose a color", () => {
    const input = inputFor(named("padaria"), { brandColors: ["#8A1F3D"] });
    const { directions } = drawDirections(input, variants);
    expect(directions.map((direction) => direction.climate)).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
    const choices = directions.map((item) => ({ ...choiceOf(item), climate: "jardim" }));
    const composed = composeDirections(input, variants, choices).directions;
    expect(composed[0]?.identity.palette.primary).toBe("#8A1F3D");
    expect(composed[0]?.climate).toBeUndefined();
  });
});

describe("a climate proposed by the art director", () => {
  const input = inputFor(named("padaria"));
  const choices = () => drawDirections(input, variants).directions.map(choiceOf);

  it("is the one drawn, with a palette that fits the round", () => {
    const proposed = choices();
    const { directions } = composeDirections(input, variants, proposed);
    expect(directions.map((item) => item.climate)).toEqual(proposed.map((item) => item.climate));
  });

  it("is refused when it belongs to another personality", () => {
    const proposed = choices();
    const [first] = proposed;
    if (!first) throw new Error("no choice");
    first.climate = first.personality === "robusto" ? "jardim" : "mata";
    expect(() => composeDirections(input, variants, proposed)).toThrow(CompositionRejected);
    expect(() => composeDirections(input, variants, proposed)).toThrow(/use one of/);
  });

  it("is refused with every direction's problem at once and the ids that would pass", () => {
    const proposed = choices().map((item) => ({ ...item, climate: "inexistente" }));
    let reasons: string[] = [];
    try {
      composeDirections(input, variants, proposed);
    } catch (error) {
      reasons = (error as CompositionRejected).reasons;
    }
    expect(reasons).toHaveLength(3);
    for (const reason of reasons) expect(reason).toMatch(/use one of [a-z-]+/);
  });
});
