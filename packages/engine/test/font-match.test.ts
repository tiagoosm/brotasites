import { compatibleFontPairs, fontPairs } from "@brotasites/catalog";
import { describe, expect, it } from "vitest";
import {
  type Direction,
  drawDirections,
  type FontMatch,
  featuresOf,
  fingerprintOf,
  finishDirections,
} from "../src/index.js";
import { businesses, fixtureVariants } from "./fixtures.js";

// E57 PR 2: directions drawn from now on carry `smartLogo`; the logo's font match changes only
// the "Do seu jeito" headings, above the confidence bar.

function drawn(): Direction[] {
  const base = businesses[0];
  if (!base) throw new Error("fixture");
  return drawDirections({ ...base, round: 0 }, fixtureVariants).directions;
}

/** A heading font that has a pair for the personality, other than the current one. */
function otherHeading(direction: Direction): { font: string; pair: string } {
  const pair = compatibleFontPairs(direction.identity.personality).find(
    (item) => item.id !== direction.identity.fontPair,
  );
  if (!pair) throw new Error("fixture: personality with one pair");
  return { font: pair.heading, pair: pair.id };
}

const match = (fontId: string, confidence: number): FontMatch => ({
  fontId,
  confidence,
  reason: "Letras sem serifa e pesadas.",
  hasText: true,
});

describe("finishDirections", () => {
  it("marks every direction smartLogo, with or without a match", () => {
    for (const direction of finishDirections(drawn(), null)) {
      expect(direction.features.smartLogo).toBe(true);
    }
  });

  it("marks every direction nameHero (E58 PR 2), with or without a match", () => {
    for (const direction of finishDirections(drawn(), null)) {
      expect(direction.features.nameHero).toBe(true);
    }
    const first = drawn()[0] as Direction;
    const { font } = otherHeading(first);
    for (const direction of finishDirections(drawn(), match(font, 0.95))) {
      expect(direction.features.nameHero).toBe(true);
    }
  });

  it("marks every direction fitTitles (E60), with or without a match", () => {
    const { font } = otherHeading(drawn()[0] as Direction);
    for (const answer of [null, match(font, 0.95)]) {
      for (const direction of finishDirections(drawn(), answer)) {
        expect(direction.features.fitTitles).toBe(true);
      }
    }
  });

  it("swaps only the fiel-a-marca pair above the bar", () => {
    const before = drawn();
    const first = before[0] as Direction;
    const { font, pair } = otherHeading(first);
    const after = finishDirections(before, match(font, 0.85));
    const fiel = after.find((item) => item.id === "fiel-a-marca") as Direction;
    const chosen = fontPairs.find((item) => item.id === fiel.identity.fontPair);
    expect(chosen?.heading).toBe(font);
    expect(fiel.features.fontPair).toBe(fiel.identity.fontPair);
    expect(fiel.identity.fingerprint).toBe(fingerprintOf(featuresOf(fiel.identity)));
    expect(fiel.features.fontMatch).toMatchObject({ fontId: font, applied: true });
    expect(pair).toBeTruthy();
    for (const other of after.filter((item) => item.id !== "fiel-a-marca")) {
      const original = before.find((item) => item.id === other.id);
      expect(other.identity.fontPair).toBe(original?.identity.fontPair);
      expect(other.features.fontMatch).toBeUndefined();
    }
  });

  it("below the bar keeps the pair and records nothing", () => {
    const before = drawn();
    const first = before[0] as Direction;
    const after = finishDirections(before, match(otherHeading(first).font, 0.5));
    expect(after[0]?.identity.fontPair).toBe(first.identity.fontPair);
    expect(after[0]?.features.fontMatch).toBeUndefined();
  });

  it("a font with no pair for the personality is recorded as not applied", () => {
    const before = drawn();
    const first = before[0] as Direction;
    const own = new Set(compatibleFontPairs(first.identity.personality).map((p) => p.heading));
    const foreign = fontPairs.find((pair) => !own.has(pair.heading));
    if (!foreign) throw new Error("fixture: every heading fits");
    const after = finishDirections(before, match(foreign.heading, 0.9));
    expect(after[0]?.identity.fontPair).toBe(first.identity.fontPair);
    expect(after[0]?.features.fontMatch).toMatchObject({ applied: false });
  });

  it("'Outras fontes' wins: an avoided pair is not applied", () => {
    const before = drawn();
    const first = before[0] as Direction;
    const { font, pair } = otherHeading(first);
    const sameHeading = fontPairs.filter((item) => item.heading === font).map((item) => item.id);
    const after = finishDirections(before, match(font, 0.9), new Set([pair, ...sameHeading]));
    expect(after[0]?.identity.fontPair).toBe(first.identity.fontPair);
    expect(after[0]?.features.fontMatch).toMatchObject({ applied: false });
  });

  it("the fingerprint ignores the markers", () => {
    const direction = drawn()[0] as Direction;
    const marked = {
      ...direction.features,
      smartLogo: true as const,
      nameHero: true as const,
      fitTitles: true as const,
      fontMatch: { ...match("archivo", 0.9), applied: true },
    };
    expect(fingerprintOf(marked)).toBe(fingerprintOf(direction.features));
  });

  it("records whether the logo has letters on every direction, whatever the confidence", () => {
    const answer = { ...match("archivo", 0.3), hasText: false };
    for (const direction of finishDirections(drawn(), answer)) {
      expect(direction.features.logoHasText).toBe(false);
      expect(direction.identity.fingerprint).toBe(fingerprintOf(direction.features));
    }
    const unknown = { ...match("archivo", 0.3), hasText: null };
    for (const direction of finishDirections(drawn(), unknown)) {
      expect(direction.features.logoHasText).toBeUndefined();
    }
  });
});
