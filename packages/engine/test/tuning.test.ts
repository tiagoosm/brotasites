import { harmonies, inTuningRange, tuningRanges } from "@brotasites/catalog";
import { describe, expect, it } from "vitest";
import {
  CompositionRejected,
  choiceOf,
  composeDirections,
  drawDirections,
  type EngineInput,
  featuresOf,
  fingerprintOf,
} from "../src/index.js";
import { businesses, fixtureVariants } from "./fixtures.js";

// E56 PR 6a: the engine's tuning and harmony, and its check of the art director's.

const inputs: EngineInput[] = businesses.map((business) => ({ ...business, round: 0 }));
const fixed = ["hero", "cta-final", "contato"];

describe("engine tuning", () => {
  it("gives every direction a tuning inside its personality's ranges", () => {
    for (const input of inputs) {
      for (const direction of drawDirections(input, fixtureVariants).directions) {
        const { tuning, personality } = direction.identity;
        expect(tuning).toBeDefined();
        if (!tuning) continue;
        expect(inTuningRange(personality, tuning)).toBe(true);
        for (const id of tuning.sectionOrder ?? []) expect(fixed).not.toContain(id);
      }
    }
  });

  it("keeps the fingerprint a function of the catalog picks only", () => {
    const direction = drawDirections(inputs[0] as EngineInput, fixtureVariants).directions[0];
    if (!direction) throw new Error("no direction");
    const { tuning: _tuning, ...withoutTuning } = direction.identity;
    expect(fingerprintOf(featuresOf(withoutTuning))).toBe(direction.identity.fingerprint);
  });
});

describe("composed tuning", () => {
  const input = inputs[2] as EngineInput;
  const choices = drawDirections(input, fixtureVariants).directions.map(choiceOf);

  it("keeps the art director's tuning and harmony when they are in range", () => {
    const first = choices[0];
    if (!first) throw new Error("no choice");
    const range = tuningRanges[first.personality];
    const tuning = {
      density: range.density[0],
      display: range.display[1],
      radius: range.radius[0],
      asymmetry: range.asymmetry[1],
      ornament: range.ornament[0],
      motion: range.motion[1],
    };
    const result = composeDirections(input, fixtureVariants, [
      { ...first, tuning, harmony: harmonies[0] },
      ...choices.slice(1),
    ]);
    expect(result.directions[0]?.identity.tuning).toEqual(tuning);
  });

  it("refuses tuning outside the personality's range and an order that moves contact", () => {
    const first = choices[0];
    if (!first) throw new Error("no choice");
    const range = tuningRanges[first.personality];
    const tuning = {
      density: range.density[1] + 0.05 > 1.2 ? range.density[0] - 0.05 : range.density[1] + 0.05,
      display: 1,
      radius: 1,
      asymmetry: 0,
      ornament: 1,
      motion: 1,
      sectionOrder: ["contato" as const],
    };
    let error: CompositionRejected | undefined;
    try {
      composeDirections(input, fixtureVariants, [{ ...first, tuning }, ...choices.slice(1)]);
    } catch (caught) {
      error = caught as CompositionRejected;
    }
    expect(error).toBeInstanceOf(CompositionRejected);
    expect(error?.reasons.join("\n")).toMatch(/tuning out of range/);
    expect(error?.reasons.join("\n")).toMatch(/section order/);
  });
});
