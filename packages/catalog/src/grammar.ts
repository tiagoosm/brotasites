import type { MarkStyle } from "./marks.js";
import type { Personality } from "./personality.js";

// The design grammar: which tokens suit each personality (docs/art-direction.md). The engine
// draws from these lists, with the weights, so each personality keeps its own feel. Font pairs list their personalities in fonts.ts.
// E62 (owner's choice of 2026-12-24): no loose geometric shapes. New directions draw no ornament,
// no pattern, only straight or slanted section edges and plain monograms; the shapes stay in the
// catalog for the sites that have them.

type Weighted = readonly [id: string, weight: number][];

export interface Grammar {
  scales: Weighted;
  shapes: Weighted;
  patterns: Weighted;
  dividers: Weighted;
  ornamentSets: Weighted;
  imageTreatments: Weighted;
  rhythms: Weighted;
  /** Monogram and wordmark styles; "logo" is used whenever the client sent a logo. */
  marks: readonly [MarkStyle, number][];
}

export const grammar: Record<Personality, Grammar> = {
  acolhedor: {
    scales: [
      ["gentle", 3],
      ["editorial", 2],
    ],
    shapes: [
      ["rounded", 3],
      ["pill", 1],
    ],
    patterns: [["none", 1]],
    dividers: [
      ["straight", 3],
      ["slant", 1],
    ],
    ornamentSets: [["none", 1]],
    imageTreatments: [
      ["offset-frame", 3],
      ["color-block", 1],
      ["grain", 1],
    ],
    rhythms: [
      ["aba", 3],
      ["calm", 2],
      ["bands", 1],
    ],
    marks: [["monogram-circle", 1]],
  },
  elegante: {
    scales: [
      ["editorial", 3],
      ["dramatic", 2],
    ],
    shapes: [
      ["sharp", 3],
      ["soft", 2],
    ],
    patterns: [["none", 1]],
    dividers: [
      ["straight", 4],
      ["slant", 1],
    ],
    ornamentSets: [["none", 1]],
    imageTreatments: [
      ["none", 2],
      ["offset-frame", 2],
      ["duotone", 1],
    ],
    rhythms: [
      ["calm", 3],
      ["dark-to-light", 2],
      ["abc", 1],
    ],
    marks: [
      ["wordmark", 3],
      ["monogram-square", 1],
    ],
  },
  moderno: {
    scales: [
      ["dramatic", 3],
      ["punchy", 2],
    ],
    shapes: [
      ["soft", 3],
      ["sharp", 2],
      ["rounded", 1],
    ],
    patterns: [["none", 1]],
    dividers: [
      ["straight", 3],
      ["slant", 2],
    ],
    ornamentSets: [["none", 1]],
    imageTreatments: [
      ["color-block", 2],
      ["offset-frame", 1],
      ["none", 1],
    ],
    rhythms: [
      ["abc", 3],
      ["bands", 2],
      ["aba", 1],
    ],
    marks: [
      ["wordmark", 3],
      ["monogram-square", 2],
      ["monogram-circle", 1],
    ],
  },
  robusto: {
    scales: [
      ["dramatic", 3],
      ["punchy", 2],
    ],
    shapes: [
      ["sharp", 3],
      ["soft", 2],
    ],
    patterns: [["none", 1]],
    dividers: [
      ["straight", 2],
      ["slant", 1],
    ],
    ornamentSets: [["none", 1]],
    imageTreatments: [
      ["duotone", 2],
      ["grain", 2],
      ["none", 1],
    ],
    rhythms: [
      ["dark-to-light", 3],
      ["abc", 2],
      ["bands", 1],
    ],
    marks: [
      ["monogram-square", 3],
      ["wordmark", 2],
    ],
  },
  ousado: {
    scales: [
      ["punchy", 3],
      ["dramatic", 1],
    ],
    shapes: [
      ["pill", 3],
      ["rounded", 2],
    ],
    patterns: [["none", 1]],
    dividers: [
      ["slant", 2],
      ["straight", 1],
    ],
    ornamentSets: [["none", 1]],
    imageTreatments: [
      ["color-block", 3],
      ["duotone", 1],
      ["grain", 1],
    ],
    rhythms: [
      ["bands", 3],
      ["abc", 2],
    ],
    marks: [
      ["monogram-circle", 2],
      ["wordmark", 1],
    ],
  },
};
