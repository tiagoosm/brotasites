import { compatibleFontPairs } from "@brotasites/catalog";
import type { Direction } from "./directions.js";
import { type FontMatch, featuresOf, fingerprintOf } from "./features.js";

// E57 PR 2 (docs/art-direction.md, "Logo"): every direction drawn from now on is marked
// `smartLogo` (the build stores brand.logo only for these, so older sites never change), and
// since E58 PR 2 `nameHero` (the build gives these the name hero), since E60 `fitTitles` (their
// titles shrink to keep every word whole) and since E63 `fineFinish`. Above the bar, the logo's font match sets the headings of "Do seu jeito" only, with a pair of its own
// personality; the other directions keep exploring.

export const FONT_MATCH_BAR = 0.7;

export function finishDirections(
  directions: readonly Direction[],
  match: FontMatch | null,
  avoidFontPairs: ReadonlySet<string> = new Set(),
): Direction[] {
  return directions.map((direction) => {
    // Whether the logo has letters holds for every direction, whatever the font confidence.
    const hasText = match && match.hasText !== null ? { logoHasText: match.hasText } : {};
    const marked: Direction = {
      ...direction,
      features: {
        ...direction.features,
        smartLogo: true,
        nameHero: true,
        fitTitles: true,
        fineFinish: true,
        ...hasText,
      },
    };
    if (direction.id !== "fiel-a-marca" || !match || match.confidence < FONT_MATCH_BAR) {
      return marked;
    }
    const pair = compatibleFontPairs(direction.identity.personality).find(
      (item) => item.heading === match.fontId && !avoidFontPairs.has(item.id),
    );
    if (!pair) {
      return {
        ...marked,
        features: { ...marked.features, fontMatch: { ...match, applied: false } },
      };
    }
    const { fingerprint: _old, ...rest } = direction.identity;
    const identity = { ...rest, fontPair: pair.id };
    const features = featuresOf(identity);
    return {
      ...direction,
      identity: { ...identity, fingerprint: fingerprintOf(features) },
      features: {
        ...features,
        ...(direction.features.exactBrand ? { exactBrand: true as const } : {}),
        smartLogo: true,
        nameHero: true,
        fitTitles: true,
        fineFinish: true,
        ...hasText,
        fontMatch: { ...match, applied: true },
      },
    };
  });
}
