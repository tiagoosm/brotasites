import { hexToOklch, type TuningKey, tuningKeys } from "@brotasites/catalog";
import type { EngineInput } from "@brotasites/engine";
import { type Direction, type DirectionsResult, designDistance } from "@brotasites/engine";

// E56 PR 6a: how varied the directions are, measured on the sample businesses (evals). The
// report reads finished directions only, so it can also score directions drawn by an older
// engine (the "before" column of docs/ai-evals/variety-2026-12-10.md).

/** The identity fields the report reads; older identities have no tuning. */
export type MeasuredDirection = Pick<Direction, "id" | "identity" | "features">;

export interface VarietyReport {
  sites: number;
  directions: number;
  distinct: {
    fontPairs: number;
    heroes: number;
    palettes: number;
    /** Accent hues in 30° buckets. */
    accentHues: number;
    /** Personality, hero, fonts, scale and shape together. */
    compositions: number;
    /** Distinct tuning values (rounded); 1 when there is none. */
    tunings: number;
  };
  /** Each tuning key's spread; null when no direction has tuning. */
  tuning: Record<TuningKey, { min: number; max: number }> | null;
  /** Design distance between the first directions of different sites of the same family. */
  sameFamily: { pairs: number; mean: number; min: number };
  /** E56 PR 6b: directions with block layouts, and distinct section arrangements among them. */
  layouts: { directions: number; arrangements: number; structures: number };
  /** E56 PR 6b: directions with a generated piece, and distinct pieces. */
  pieces: { directions: number; distinct: number };
}

const count = (values: Iterable<string>) => new Set(values).size;
const round2 = (value: number) => Math.round(value * 100) / 100;

export function varietyReport(
  sites: readonly { family: string; directions: readonly MeasuredDirection[] }[],
): VarietyReport {
  const all = sites.flatMap((site) => site.directions);
  const identities = all.map((direction) => direction.identity);
  const tuned = identities.flatMap((identity) => (identity.tuning ? [identity.tuning] : []));
  const tuning =
    tuned.length === 0
      ? null
      : (Object.fromEntries(
          tuningKeys.map((key) => {
            const values = tuned.map((item) => item[key]);
            return [key, { min: Math.min(...values), max: Math.max(...values) }];
          }),
        ) as Record<TuningKey, { min: number; max: number }>);
  const distances: number[] = [];
  sites.forEach((site, index) => {
    const first = site.directions[0];
    if (!first) return;
    for (const other of sites.slice(index + 1)) {
      const theirs = other.directions[0];
      if (other.family === site.family && theirs) {
        distances.push(designDistance(first.features, theirs.features));
      }
    }
  });
  const layouts = identities.flatMap((identity) =>
    Object.entries(identity.layouts ?? {}).map(
      ([section, layout]) => `${section}|${layout?.arrangement}|${layout?.columns}|${layout?.look}`,
    ),
  );
  const pieces = identities.flatMap((identity) =>
    identity.ornamentPiece ? [identity.ornamentPiece.fingerprint] : [],
  );
  return {
    sites: sites.length,
    directions: all.length,
    distinct: {
      fontPairs: count(identities.map((identity) => identity.fontPair)),
      heroes: count(identities.map((identity) => identity.heroVariant)),
      palettes: count(identities.map((i) => `${i.palette.primary}|${i.palette.accent}`)),
      accentHues: count(
        identities.map((i) => String(Math.floor(hexToOklch(i.palette.accent).h / 30))),
      ),
      compositions: count(
        identities.map((i) =>
          [i.personality, i.heroVariant, i.fontPair, i.typeScale, i.shape].join("|"),
        ),
      ),
      tunings: Math.max(
        1,
        count(tuned.map((item) => tuningKeys.map((key) => item[key].toFixed(2)).join("|"))),
      ),
    },
    tuning,
    sameFamily: {
      pairs: distances.length,
      mean: distances.length ? round2(distances.reduce((a, b) => a + b, 0) / distances.length) : 0,
      min: distances.length ? round2(Math.min(...distances)) : 0,
    },
    layouts: {
      directions: identities.filter((identity) => Object.keys(identity.layouts ?? {}).length > 0)
        .length,
      arrangements: count(layouts),
      // The page's structure: the hero, each section's variant, and the layouts that replace them.
      structures: count(
        identities.map((i) => JSON.stringify([i.heroVariant, i.sectionVariants, i.layouts ?? {}])),
      ),
    },
    pieces: { directions: pieces.length, distinct: count(pieces) },
  };
}

/** The same as drawnSites, for a provider that answers asynchronously (the AI director). */
export async function drawnSitesAsync(
  inputs: readonly EngineInput[],
  draw: (input: EngineInput) => Promise<Pick<DirectionsResult, "directions">>,
): Promise<{ family: string; directions: MeasuredDirection[] }[]> {
  const sites: { family: string; directions: MeasuredDirection[] }[] = [];
  for (const input of inputs) {
    const previous: { round: number; identity: Direction["identity"] }[] = [];
    for (let round = 0; round < 3; round++) {
      const result = await draw({ ...input, round, previous: [...previous] });
      sites.push({ family: input.family, directions: [...result.directions] });
      for (const direction of result.directions)
        previous.push({ round, identity: direction.identity });
    }
  }
  return sites;
}

/** Draws every business's first round and two redos with `draw` (the engine, or another). */
export function drawnSites(
  inputs: readonly EngineInput[],
  draw: (input: EngineInput) => Pick<DirectionsResult, "directions">,
): { family: string; directions: MeasuredDirection[] }[] {
  return inputs.flatMap((input) => {
    const rounds: { family: string; directions: MeasuredDirection[] }[] = [];
    const previous: { round: number; identity: Direction["identity"] }[] = [];
    for (let round = 0; round < 3; round++) {
      const result = draw({ ...input, round, previous: [...previous] });
      rounds.push({ family: input.family, directions: [...result.directions] });
      for (const direction of result.directions)
        previous.push({ round, identity: direction.identity });
    }
    return rounds;
  });
}
