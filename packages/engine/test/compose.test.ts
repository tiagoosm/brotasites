import { contrastIssues, familyInfo } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import {
  allowedVariants,
  CompositionRejected,
  choiceOf,
  composeDirections,
  drawDirections,
  type EngineInput,
} from "../src/index.js";
import { businesses, fixtureVariants } from "./fixtures.js";

type Choice = ReturnType<typeof choiceOf>;
const inputs: EngineInput[] = businesses.map((business) => ({ ...business, round: 0 }));

describe("composeDirections", () => {
  it("accepts the engine's own choices for the 30 businesses, with AA palettes", () => {
    let accepted = 0;
    for (const input of inputs) {
      const choices = drawDirections(input, fixtureVariants).directions.map(choiceOf);
      try {
        const result = composeDirections(input, fixtureVariants, choices);
        accepted++;
        for (const direction of result.directions) {
          expect(contrastIssues(direction.identity.palette)).toEqual([]);
        }
      } catch (error) {
        // Only a distance can fail: the palettes are redrawn, every id is valid.
        expect((error as CompositionRejected).reasons.join()).toMatch(/too close/);
      }
    }
    expect(accepted).toBeGreaterThanOrEqual(27);
  });

  it("rejects ids outside the catalog, the family or the personality", () => {
    const input = inputs[0] as EngineInput;
    const choices = drawDirections(input, fixtureVariants).directions.map(choiceOf);
    const broken = choices.map((choice, index) =>
      index === 0
        ? { ...choice, heroVariant: "hero-made-up", fontPair: "comic-sans", shape: "zigzag-x" }
        : choice,
    );
    let error: CompositionRejected | undefined;
    try {
      composeDirections(input, fixtureVariants, broken);
    } catch (caught) {
      error = caught as CompositionRejected;
    }
    expect(error).toBeInstanceOf(CompositionRejected);
    expect(error?.reasons.join("\n")).toMatch(/hero hero-made-up/);
    expect(error?.reasons.join("\n")).toMatch(/font pair comic-sans/);
    expect(error?.reasons.join("\n")).toMatch(/shape zigzag-x/);
  });

  it("rejects a missing direction and three copies of the same design", () => {
    const input = inputs[1] as EngineInput;
    const choices = drawDirections(input, fixtureVariants).directions.map(choiceOf);
    expect(() => composeDirections(input, fixtureVariants, choices.slice(0, 2))).toThrow(
      CompositionRejected,
    );
    const first = choices[0] as (typeof choices)[number];
    // Only the hero changes (E62 already refuses a repeated one).
    const heroes = allowedVariants(fixtureVariants, "hero", input, first.personality);
    const same = (["fiel-a-marca", "evolucao", "contraste"] as const).map((id, index) => ({
      ...first,
      heroVariant: heroes[index]?.id as string,
      id,
    }));
    expect(() => composeDirections(input, fixtureVariants, same)).toThrow(/too close/);
  });

  it("rejects a font pair repeated between two directions (E59 PR 2)", () => {
    const input = inputs[0] as EngineInput;
    const choices = drawDirections(input, fixtureVariants).directions.map(choiceOf);
    const [first, second, third] = choices as [Choice, Choice, Choice];
    const hero = allowedVariants(fixtureVariants, "hero", input, first.personality).find(
      (item) => ![first.heroVariant, third.heroVariant].includes(item.id),
    );
    const repeated = [first, { ...first, id: second.id, heroVariant: hero?.id as string }, third];
    expect(() => composeDirections(input, fixtureVariants, repeated)).toThrow(
      /fiel-a-marca and evolucao share the font pair/,
    );
  });

  it("keeps the minimum distance from other sites of the same family and city", () => {
    const input = inputs[0] as EngineInput;
    const drawn = drawDirections(input, fixtureVariants);
    const choices = drawn.directions.map(choiceOf);
    const neighbors = composeDirections(input, fixtureVariants, choices).directions.map(
      (direction) => direction.features,
    );
    expect(() => composeDirections(input, fixtureVariants, choices, neighbors)).toThrow(
      /another site/,
    );
  });
});

describe("layouts and the generated piece (E56 PR 6b)", () => {
  const piece = {
    fingerprint: "0a1b2c3d4e5f6a7b",
    motif: "espiral" as const,
    viewBox: "0 0 100 100" as const,
    parts: [{ kind: "fill" as const, d: "M10 10L90 10L50 90Z" }],
  };
  const onPage = (input: EngineInput) => input.sections ?? familyInfo[input.family].defaultSections;
  const accepted = () => {
    for (const input of inputs) {
      const choices = drawDirections(input, fixtureVariants).directions.map(choiceOf);
      try {
        composeDirections(input, fixtureVariants, choices);
        return { input, choices };
      } catch {}
    }
    throw new Error("no accepted fixture");
  };

  it("passes the layouts and the piece into the identity", () => {
    const { input, choices } = accepted();
    const sections = onPage(input);
    const section = sections.includes("servicos") ? "servicos" : "sobre";
    const layout =
      section === "servicos"
        ? { arrangement: "tabela", columns: 1, look: "plain" }
        : { arrangement: "empilhado", columns: 1, look: "plain" };
    const next = choices.map((choice, index) =>
      index === 0 ? { ...choice, layouts: { [section]: layout }, ornamentPiece: piece } : choice,
    );
    const result = composeDirections(input, fixtureVariants, next);
    const first = result.directions[0]?.identity;
    expect(first?.layouts).toEqual({ [section]: layout });
    expect(first?.ornamentPiece).toEqual(piece);
    expect(result.directions[1]?.identity.layouts).toBeUndefined();
    expect(
      choiceOf(result.directions[0] as (typeof result.directions)[number]).ornamentPiece,
    ).toEqual(piece);
  });

  it("refuses a layout for a section off the page, a wrong arrangement and a bad piece", () => {
    const { input, choices } = accepted();
    const off = (["galeria", "depoimentos", "como-funciona"] as const).find(
      (section) => !onPage(input).includes(section),
    );
    const next = choices.map((choice, index) =>
      index === 0
        ? {
            ...choice,
            layouts: {
              [onPage(input).includes("servicos") ? "servicos" : "sobre"]: {
                arrangement: "mosaico",
                columns: 1,
                look: "plain",
              },
              ...(off ? { [off]: { arrangement: "cartoes", columns: 2, look: "card" } } : {}),
            },
            ornamentPiece: { ...piece, parts: [{ kind: "fill", d: "M0 0 url(x)" }] },
          }
        : choice,
    ) as typeof choices;
    let error: CompositionRejected | undefined;
    try {
      composeDirections(input, fixtureVariants, next);
    } catch (caught) {
      error = caught as CompositionRejected;
    }
    const text = error?.reasons.join("\n") ?? "";
    expect(text).toMatch(/layout/);
    expect(text).toMatch(/piece/);
    if (off) expect(text).toMatch(new RegExp(`layout for ${off}`));
  });
});
