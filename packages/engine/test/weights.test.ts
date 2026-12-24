import { describe, expect, it } from "vitest";
import {
  activeVariants,
  type CatalogWeights,
  CompositionRejected,
  choiceOf,
  choicesOfIdentity,
  composeDirections,
  compositionKey,
  type Direction,
  drawDirections,
  type EngineInput,
  learnedWeight,
  MIN_EXPLORATION,
  NO_WEIGHTS,
  RECOMMENDED_WEIGHT,
  variantWeight,
} from "../src/index.js";
import { businesses, fixtureVariants } from "./fixtures.js";

// The admin's catalog decisions (docs/catalog-promotion.md): recommended compositions are drawn
// more, retired ones never, and the draw keeps exploring.

const inputs: EngineInput[] = businesses.map((business) => ({ ...business, round: 0 }));

describe("catalog weights", () => {
  it("change nothing when there are none", () => {
    for (const input of inputs.slice(0, 5)) {
      expect(drawDirections(input, fixtureVariants, [], NO_WEIGHTS)).toEqual(
        drawDirections(input, fixtureVariants),
      );
    }
  });

  it("never draw a retired variant while the section has another", () => {
    const counts = new Map<string, number>();
    for (const input of inputs) {
      for (const direction of drawDirections(input, fixtureVariants).directions) {
        const id = direction.identity.heroVariant;
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    const [mostUsed] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
    expect(mostUsed).toBeDefined();
    const weights: CatalogWeights = {
      ...NO_WEIGHTS,
      variants: { [mostUsed as string]: "retired" },
    };
    for (const input of inputs) {
      const heroes = drawDirections(input, fixtureVariants, [], weights).directions.map(
        (direction) => direction.identity.heroVariant,
      );
      const others = activeVariants(fixtureVariants, weights).filter(
        (variant) =>
          variant.section === "hero" &&
          (variant.families === "all" || variant.families.includes(input.family)),
      );
      if (others.some((variant) => variant.id !== mostUsed)) expect(heroes).not.toContain(mostUsed);
    }
  });

  it("keep a section's last variant even when it is retired", () => {
    const heroes = fixtureVariants.filter((variant) => variant.section === "hero");
    const weights: CatalogWeights = {
      ...NO_WEIGHTS,
      variants: Object.fromEntries(heroes.map((variant) => [variant.id, "retired"])),
    };
    expect(activeVariants(fixtureVariants, weights).filter((v) => v.section === "hero")).toEqual(
      heroes,
    );
  });

  it("draw recommended compositions more, never in Contraste, and keep exploring", () => {
    // Recommend the second direction (Evolução) of every business, as an admin would after seeing them.
    const recommended = inputs.map((input) =>
      choicesOfIdentity(
        (drawDirections(input, fixtureVariants).directions[1] as Direction).identity,
      ),
    );
    const weights: CatalogWeights = {
      variants: {},
      compositions: Object.fromEntries(recommended.map((c) => [compositionKey(c), "recommended"])),
      recommended,
    };
    const keys = new Set(Object.keys(weights.compositions));
    let suggestions = 0;
    let fromRecommended = 0;
    for (const input of inputs) {
      for (const direction of drawDirections(input, fixtureVariants, [], weights).directions) {
        suggestions++;
        const key = compositionKey(choicesOfIdentity(direction.identity));
        if (keys.has(key)) {
          fromRecommended++;
          expect(direction.id).not.toBe("contraste");
        }
      }
    }
    expect(fromRecommended).toBeGreaterThan(0);
    expect(1 - fromRecommended / suggestions).toBeGreaterThanOrEqual(MIN_EXPLORATION);
  });

  it("still follow a decision made before E62, when compositions had ornaments", () => {
    const input = inputs[0] as EngineInput;
    const first = drawDirections(input, fixtureVariants).directions;
    const choices = choicesOfIdentity((first[0] as Direction).identity);
    expect(choices.ornamentSet).toBe("none");
    const weights: CatalogWeights = {
      ...NO_WEIGHTS,
      compositions: { [compositionKey({ ...choices, ornamentSet: "organic" })]: "retired" },
    };
    const again = drawDirections(input, fixtureVariants, [], weights).directions;
    expect(again.map((d) => compositionKey(choicesOfIdentity(d.identity)))).not.toContain(
      compositionKey(choices),
    );
    expect(() =>
      composeDirections(input, fixtureVariants, first.map(choiceOf), [], weights),
    ).toThrow(/was retired/);
  });

  it("retire a composition from the draw and from the art director's proposals", () => {
    const input = inputs[0] as EngineInput;
    const first = drawDirections(input, fixtureVariants).directions;
    const retiredKey = compositionKey(choicesOfIdentity((first[0] as Direction).identity));
    const weights: CatalogWeights = {
      ...NO_WEIGHTS,
      compositions: { [retiredKey]: "retired" },
    };
    const again = drawDirections(input, fixtureVariants, [], weights).directions;
    expect(again.map((d) => compositionKey(choicesOfIdentity(d.identity)))).not.toContain(
      retiredKey,
    );
    expect(() =>
      composeDirections(input, fixtureVariants, first.map(choiceOf), [], weights),
    ).toThrow(CompositionRejected);
  });
});

describe("learned weights (E56 PR 7)", () => {
  it("stay at 1 until a variant was shown 5 times", () => {
    expect(learnedWeight({ suggested: 4, chosen: 4, redone: 0, approved: 4 })).toBe(1);
  });

  it("go up to the cap for a variant clients choose and approve", () => {
    expect(learnedWeight({ suggested: 10, chosen: 8, redone: 0, approved: 4 })).toBe(2);
  });

  it("go down to the floor, never to zero, for a variant clients pass over", () => {
    expect(learnedWeight({ suggested: 20, chosen: 0, redone: 10, approved: 0 })).toBe(0.5);
  });

  it("sit near 1 for a variant chosen one time in three", () => {
    const weight = learnedWeight({ suggested: 30, chosen: 10, redone: 0, approved: 0 });
    expect(weight).toBeGreaterThan(0.8);
    expect(weight).toBeLessThan(1.1);
  });

  it("lose to the admin: retired is 0 and recommended is the admin's cap", () => {
    const weights: CatalogWeights = {
      ...NO_WEIGHTS,
      variants: { a: "retired", b: "recommended" },
      learned: { a: 2, b: 0.5, c: 1.7 },
    };
    expect(variantWeight("a", weights)).toBe(0);
    expect(variantWeight("b", weights)).toBe(RECOMMENDED_WEIGHT);
    expect(variantWeight("c", weights)).toBe(1.7);
    expect(variantWeight("d", weights)).toBe(1);
  });

  it("draw a favored variant more and ignore ids the catalog no longer has", () => {
    const input = inputs[0] as EngineInput;
    const hero = (weights: CatalogWeights) => {
      const counts = new Map<string, number>();
      for (let round = 0; round < 60; round++) {
        for (const direction of drawDirections(
          { ...input, name: `${input.name}${round}` },
          fixtureVariants,
          [],
          weights,
        ).directions) {
          counts.set(
            direction.identity.heroVariant,
            (counts.get(direction.identity.heroVariant) ?? 0) + 1,
          );
        }
      }
      return counts;
    };
    const plain = hero(NO_WEIGHTS);
    const favorite = [...plain.keys()].sort()[0] as string;
    const favored = hero({ ...NO_WEIGHTS, learned: { [favorite]: 2, "no-such-variant": 2 } });
    expect(favored.get(favorite) ?? 0).toBeGreaterThan(plain.get(favorite) ?? 0);
  });
});
