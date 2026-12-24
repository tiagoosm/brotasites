import { climates, personalities, variants } from "@brotasites/catalog";
import { choiceOf, drawDirections, type EngineInput } from "@brotasites/engine";
import { describe, expect, it } from "vitest";
import { catalogMenu, choicesOf, compositionOf, compositionSchema } from "../src/composition.js";

// E62 PR 2: the art director picks the page behind the colors when the client chose none.

const input: EngineInput = {
  name: "Casa Azul",
  city: "Campinas",
  category: "padaria",
  family: "food",
  feelings: [],
  brandColors: [],
  hasLogo: false,
  photos: "good",
  round: 0,
};

describe("the climate in the art director's answer (E62)", () => {
  it("is on the menu of every personality, light and dark", () => {
    const menu = catalogMenu(input, variants);
    for (const personality of personalities) {
      const offered = menu[personality]?.climates ?? [];
      expect(offered.map(([id]) => id)).toEqual(climates[personality].map((item) => item.id));
      expect(new Set(offered.map(([, mode]) => mode)).size).toBe(2);
    }
  });

  it("travels from the answer to the engine, and only ids of the catalog pass", () => {
    const choices = drawDirections(input, variants).directions.map(choiceOf);
    const answer = compositionOf(choices);
    const parsed = compositionSchema(input, variants).parse(answer);
    expect(choicesOf(parsed).map((item) => item.climate)).toEqual(choices.map((c) => c.climate));
    const invented = structuredClone(answer) as Record<string, { climate: string }>;
    (invented.contraste as { climate: string }).climate = "roxo-neon";
    expect(compositionSchema(input, variants).safeParse(invented).success).toBe(false);
  });
});
