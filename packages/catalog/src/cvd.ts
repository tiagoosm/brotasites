import type { Palette } from "@brotasites/schema/v1.2";

// E56 PR 6a: palettes legible for color-blind visitors. Each color is simulated under the three
// dichromacies (Machado, Oliveira and Fernandes 2009, severity 1, in linear sRGB) and the pairs
// that carry meaning must stay apart in OKLab: the primary from the accent (two roles a visitor
// tells apart) and from the background (buttons on the page).

export const CVD_MIN_PRIMARY_ACCENT = 0.08;
export const CVD_MIN_PRIMARY_BACKGROUND = 0.06;

type Matrix = readonly [readonly number[], readonly number[], readonly number[]];

export const cvdMatrices: Record<"protanopia" | "deuteranopia" | "tritanopia", Matrix> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

function linear(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  return [0, 2, 4].map((at) => toLinear(Number.parseInt(value.slice(at, at + 2), 16) / 255)) as [
    number,
    number,
    number,
  ];
}

function oklab([r, g, b]: readonly number[]): [number, number, number] {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const [cr, cg, cb] = [clamp(r ?? 0), clamp(g ?? 0), clamp(b ?? 0)];
  const l = Math.cbrt(0.4122214708 * cr + 0.5363325363 * cg + 0.0514459929 * cb);
  const m = Math.cbrt(0.2119034982 * cr + 0.6806995451 * cg + 0.1073969566 * cb);
  const s = Math.cbrt(0.0883024619 * cr + 0.2817188376 * cg + 0.6299787005 * cb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function simulate(hex: string, matrix: Matrix): [number, number, number] {
  const rgb = linear(hex);
  return matrix.map((row) => row.reduce((sum, k, i) => sum + k * (rgb[i] ?? 0), 0)) as [
    number,
    number,
    number,
  ];
}

/** OKLab distance between two colors as a color-blind visitor of each kind sees them (smallest). */
export function cvdDistance(a: string, b: string): number {
  return Math.min(
    ...Object.values(cvdMatrices).map((matrix) => {
      const [l1, a1, b1] = oklab(simulate(a, matrix));
      const [l2, a2, b2] = oklab(simulate(b, matrix));
      return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
    }),
  );
}

/** The pairs of a palette that merge for a color-blind visitor; empty when it is legible. */
export function cvdIssues(palette: Pick<Palette, "primary" | "accent" | "background">): string[] {
  const issues: string[] = [];
  for (const [kind, matrix] of Object.entries(cvdMatrices)) {
    const distance = (a: string, b: string) => {
      const [l1, a1, b1] = oklab(simulate(a, matrix));
      const [l2, a2, b2] = oklab(simulate(b, matrix));
      return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
    };
    if (distance(palette.primary, palette.accent) < CVD_MIN_PRIMARY_ACCENT) {
      issues.push(`primary and accent merge under ${kind}`);
    }
    if (distance(palette.primary, palette.background) < CVD_MIN_PRIMARY_BACKGROUND) {
      issues.push(`primary and background merge under ${kind}`);
    }
  }
  return issues;
}
