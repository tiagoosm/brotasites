import { heroLook, type Personality, personalities, variants } from "@brotasites/catalog";
import { categories, families } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import {
  allowedVariants,
  choiceOf,
  composeDirections,
  drawDirections,
  type EngineInput,
  groupedCategories,
  startingTrios,
} from "../src/index.js";

// E62 PR 1: every round starts from 3 personalities and 3 hero layouts, for every trade.

const photoStates = ["none", "weak", "good"] as const;
const feelingSets = [[], ["moderno"], ["acolhedor", "robusto"]] as const;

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

describe("starting points (E62)", () => {
  it("gives every category at least 3 trios of 3 different personalities", () => {
    for (const category of categories) {
      const trios = startingTrios(inputFor(category));
      expect(new Set(trios.map(String)).size, category.id).toBeGreaterThanOrEqual(3);
      for (const trio of trios) expect(new Set(trio).size, category.id).toBe(3);
    }
  });

  it("names only real categories of the family, each in one group", () => {
    const known = new Set(categories.map((item) => `${item.family} ${item.id}`));
    const named = groupedCategories.map((item) => `${item.family} ${item.id}`);
    expect(named.filter((item) => !known.has(item))).toEqual([]);
    expect(named.length).toBe(new Set(named).size);
  });

  it("keeps the 4 earlier category profiles among the options", () => {
    const profiles: Record<string, Personality[]> = {
      "artes-marciais": ["robusto", "ousado", "moderno"],
      "escolinha-esportes": ["ousado", "robusto", "moderno"],
      natacao: ["moderno", "acolhedor", "robusto"],
      academia: ["robusto", "moderno", "ousado"],
    };
    for (const [id, profile] of Object.entries(profiles)) {
      const category = categories.find((item) => item.id === id);
      if (!category) throw new Error(id);
      expect(startingTrios(inputFor(category))).toContainEqual(profile);
    }
  });

  it("never suggests ousado to regulated health", () => {
    for (const category of categories.filter((item) => item.family === "health")) {
      expect(startingTrios(inputFor(category)).flat(), category.id).not.toContain("ousado");
    }
  });

  it("uses more than one trio across businesses of the same trade", () => {
    const category = categories.find((item) => item.id === "padaria");
    if (!category) throw new Error("padaria");
    const firsts = Array.from({ length: 20 }, (_, n) =>
      drawDirections(inputFor(category, { name: `Padaria ${n}` }), variants)
        .directions.map((direction) => direction.identity.personality)
        .join(),
    );
    expect(new Set(firsts).size).toBeGreaterThanOrEqual(3);
  });

  it("offers every family and personality 3 hero looks, with and without photos", () => {
    for (const family of families) {
      const category = categories.find((item) => item.family === family);
      if (!category) throw new Error(family);
      for (const photos of photoStates) {
        for (const personality of personalities) {
          const heroes = allowedVariants(
            variants,
            "hero",
            inputFor(category, { photos }),
            personality,
          );
          const looks = new Set(heroes.map((hero) => heroLook(hero.id)));
          expect(looks.size, `${family} ${personality} ${photos}`).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it("draws 3 personalities and 3 hero looks in every round, the client's feelings first", {
    timeout: 120_000,
  }, () => {
    for (const category of categories) {
      for (const photos of photoStates) {
        for (const feelings of feelingSets) {
          const input = inputFor(category, { photos, feelings });
          const drawn = drawDirections(input, variants).directions.map((item) => item.identity);
          const where = `${category.id} ${photos} ${feelings.join("+")}`;
          const used = drawn.map((identity) => identity.personality);
          expect(new Set(used).size, where).toBe(3);
          expect(used.slice(0, feelings.length), where).toEqual(feelings);
          const looks = drawn.map((identity) => heroLook(identity.heroVariant));
          expect(new Set(looks).size, where).toBe(3);
        }
      }
    }
  });

  it("lets the client's ask for another layout win over the round's own variety", () => {
    const category = categories.find((item) => item.id === "eletricista");
    if (!category) throw new Error("eletricista");
    const input = inputFor(category, { photos: "none" });
    const [split] = drawDirections(input, variants).directions;
    if (!split) throw new Error("no direction");
    // Every hero but the poster was seen: all 3 may be posters, never one the client refused.
    const previous = ["hero-split", "hero-arch", "hero-feast"].map((heroVariant) => ({
      round: 0,
      identity: { ...split.identity, heroVariant },
    }));
    const redo = drawDirections(
      { ...input, round: 1, previous, feedback: { reasons: ["layout"] } },
      variants,
    );
    expect(new Set(redo.directions.map((item) => item.identity.heroVariant))).toEqual(
      new Set(["hero-poster"]),
    );
  });

  it("refuses a composition that repeats a hero look while another fits", () => {
    const category = categories.find((item) => item.id === "padaria");
    if (!category) throw new Error("padaria");
    const input = inputFor(category, { photos: "none" });
    const choices = drawDirections(input, variants).directions.map(choiceOf);
    expect(() => composeDirections(input, variants, choices)).not.toThrow(/same hero look/);
    const [first, second] = choices;
    if (!first || !second) throw new Error("no choices");
    first.heroVariant = "hero-split";
    second.heroVariant = "hero-split";
    expect(() => composeDirections(input, variants, choices)).toThrow(/same hero look/);
  });
});
