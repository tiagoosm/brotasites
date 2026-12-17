import { contrastRatio } from "../color.js";

// E58 PR 3, the immersive hero (docs/schema-1.3.md, "Immersive hero"): the photo fills the hero
// and a gradient in the theme's background color sits under the text. The build measures the
// photo (subject and light under the text) and stores `design.heroPhoto`: where to center the
// crop and how strong the gradient must be for the text to stay readable on the worst pixel.

/** The contrast the math aims at: WCAG AA (4.5:1) plus a margin for color and resampling. */
export const IMMERSIVE_TARGET = 5;
/** Scrim opacities tried, weakest first (the template has a class for each). */
export const SCRIM_STEPS = [0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95] as const;

export interface ScrimPalette {
  background: string;
  text: string;
}

export interface MeasuredFrame {
  focus: { x: number; y: number };
  luminance: { min: number; max: number };
}

export interface HeroPhoto {
  /** CSS object-position, "x% y%". */
  focus: string;
  /** Scrim opacity at the text, one of SCRIM_STEPS. */
  scrim: number;
}

const hexOf = (values: number[]) =>
  `#${values.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
const rgbOf = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

/** A gray with the given relative luminance, in sRGB. */
function grayOf(luminance: number): number[] {
  const l = Math.min(1, Math.max(0, luminance));
  const c = l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055;
  const v = c * 255;
  return [v, v, v];
}

/**
 * The weakest scrim that keeps the text (the immersive hero sets every line in it, the muted
 * color included) at IMMERSIVE_TARGET over both the
 * darkest and the brightest measured pixel (blended in sRGB, as browsers do). Without a measure
 * it assumes pure black and pure white. Undefined when no step is enough.
 */
export function scrimFor(
  palette: ScrimPalette,
  luminance: { min: number; max: number } | undefined,
): number | undefined {
  const extremes = luminance ? [luminance.min, luminance.max] : [0, 1];
  const bg = rgbOf(palette.background);
  return SCRIM_STEPS.find((alpha) =>
    extremes.every((lum) => {
      const pixel = grayOf(lum);
      const under = hexOf(bg.map((value, i) => alpha * value + (1 - alpha) * (pixel[i] ?? 0)));
      return contrastRatio(palette.text, under) >= IMMERSIVE_TARGET;
    }),
  );
}

/** What the build stores for an immersive hero, or undefined when no scrim is enough. */
export function immersivePhotoOf(
  palette: ScrimPalette,
  frame: MeasuredFrame | undefined,
): HeroPhoto | undefined {
  const scrim = scrimFor(palette, frame?.luminance);
  if (scrim === undefined) return undefined;
  const focus = frame ? `${frame.focus.x}% ${frame.focus.y}%` : "50% 50%";
  return { focus, scrim };
}
