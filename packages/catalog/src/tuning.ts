import type { Tuning } from "@brotasites/schema/v1.2";
import type { Personality } from "./personality.js";
import type { Random } from "./random.js";

// E56 PR 6a: each personality's sub-range of the continuous parameters (the schema holds the
// outer bounds). An elegant site is never dense, a bold one never still; the art director and
// the engine choose inside these, and the engine refuses anything outside.

export const tuningKeys = [
  "density",
  "display",
  "radius",
  "asymmetry",
  "ornament",
  "motion",
] as const;
export type TuningKey = (typeof tuningKeys)[number];
type Ranges = Record<TuningKey, readonly [number, number]>;

export const tuningRanges: Record<Personality, Ranges> = {
  acolhedor: {
    density: [0.9, 1.1],
    display: [0.95, 1.08],
    radius: [0.8, 1.4],
    asymmetry: [0, 0.4],
    ornament: [0.6, 1],
    motion: [0.5, 0.9],
  },
  elegante: {
    density: [1, 1.2],
    display: [0.95, 1.15],
    radius: [0, 1],
    asymmetry: [0, 0.6],
    ornament: [0.3, 0.8],
    motion: [0.3, 0.7],
  },
  moderno: {
    density: [0.85, 1.1],
    display: [0.95, 1.12],
    radius: [0.5, 1.3],
    asymmetry: [0.2, 0.9],
    ornament: [0.2, 0.7],
    motion: [0.5, 1],
  },
  robusto: {
    density: [0.8, 1],
    display: [1, 1.15],
    radius: [0, 0.8],
    asymmetry: [0, 0.5],
    ornament: [0.4, 0.9],
    motion: [0.4, 0.8],
  },
  ousado: {
    density: [0.85, 1.1],
    display: [1, 1.15],
    radius: [0.4, 1.5],
    asymmetry: [0.3, 1],
    ornament: [0.5, 1],
    motion: [0.6, 1],
  },
};

const round = (value: number) => Math.round(value * 100) / 100;

/** The engine's tuning: drawn from the seed inside the personality's ranges. */
export function drawTuning(random: Random, personality: Personality): Tuning {
  const ranges = tuningRanges[personality];
  return Object.fromEntries(
    tuningKeys.map((key) => [key, round(random.range(ranges[key][0], ranges[key][1]))]),
  ) as unknown as Tuning;
}

/** True when every value sits inside the personality's ranges (2 decimals of slack). */
export function inTuningRange(personality: Personality, tuning: Tuning): boolean {
  const ranges = tuningRanges[personality];
  return tuningKeys.every((key) => {
    const value = tuning[key];
    return value >= ranges[key][0] - 0.005 && value <= ranges[key][1] + 0.005;
  });
}

const fixed = (value: number) => value.toFixed(2);

/** Motion never stops entirely: 0 keeps 35% of the preset's distance and timing. */
export const motionFactor = (motion: number) => 0.35 + 0.65 * motion;

/** The CSS variables a tuning sets or scales; every value is a number we format ourselves. */
export function tuningVariables(
  tuning: Tuning | undefined,
  base: Record<string, string>,
): Record<string, string> {
  if (!tuning) return { "--density": "1", "--asymmetry": "0", "--ornament-strength": "1" };
  const scaled: Record<string, string> = {
    "--density": fixed(tuning.density),
    "--asymmetry": fixed(tuning.asymmetry),
    "--ornament-strength": fixed(tuning.ornament),
  };
  for (const name of [
    "--radius-sm",
    "--radius-md",
    "--radius-lg",
    "--radius-button",
    "--radius-image",
  ]) {
    const value = base[name];
    // Only a single length is scaled: pills (999px) stay round, a unitless 0 is left alone (calc(0 * k)
    // is a number, not a length, and would drop every declaration using it).
    if (value !== undefined && value !== "999px" && /^\d*\.?\d+(px|rem|em)$/.test(value)) {
      scaled[name] = `calc(${value} * ${fixed(tuning.radius)})`;
    }
  }
  const pattern = base["--pattern-color"];
  if (pattern) {
    scaled["--pattern-color"] = pattern.replace(
      / (\d+(?:\.\d+)?)%/,
      (_, n) => ` ${fixed(Number(n) * tuning.ornament)}%`,
    );
  }
  const display = base["--step-display"];
  if (display) scaled["--step-display"] = `calc(${display} * ${fixed(tuning.display)})`;
  for (const name of ["--anim-shift", "--anim-enter", "--anim-stagger"]) {
    const value = base[name];
    if (value) scaled[name] = `calc(${value} * ${fixed(motionFactor(tuning.motion))})`;
  }
  return scaled;
}
