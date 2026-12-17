import { contrastRatio, luminance } from "../color.js";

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

/**
 * The darkest and brightest value of each channel under the text, as two colors. Every pixel's
 * color lies between them channel by channel, so after the blend its luminance lies between
 * theirs: two checks bound them all, saturated colors included.
 */
export interface ColorRange {
  dark: string;
  light: string;
}

export interface MeasuredFrame {
  focus: { x: number; y: number };
  range: ColorRange;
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

const WORST: ColorRange = { dark: "#000000", light: "#FFFFFF" };

/**
 * The weakest scrim that keeps the text (the immersive hero sets every line in it, the muted
 * color included) at IMMERSIVE_TARGET over every color in the measured range, blended in sRGB
 * as browsers do: both ends of the range must clear the target on the same side of the text (a
 * range that straddles the text's own luminance has a pixel the text disappears on). Without a
 * measure it assumes black to white. Undefined when no step is enough.
 */
export function scrimFor(palette: ScrimPalette, range: ColorRange | undefined): number | undefined {
  const { dark, light } = range ?? WORST;
  const bg = rgbOf(palette.background);
  const under = (alpha: number, pixel: string) => {
    const rgb = rgbOf(pixel);
    return hexOf(bg.map((value, i) => alpha * value + (1 - alpha) * (rgb[i] ?? 0)));
  };
  const textLum = luminance(palette.text);
  return SCRIM_STEPS.find((alpha) => {
    const low = under(alpha, dark);
    const high = under(alpha, light);
    const sameSide =
      (luminance(low) >= textLum && luminance(high) >= textLum) ||
      (luminance(low) <= textLum && luminance(high) <= textLum);
    return (
      sameSide &&
      contrastRatio(palette.text, low) >= IMMERSIVE_TARGET &&
      contrastRatio(palette.text, high) >= IMMERSIVE_TARGET
    );
  });
}

/** What the build stores for an immersive hero, or undefined when no scrim is enough. */
export function immersivePhotoOf(
  palette: ScrimPalette,
  frame: MeasuredFrame | undefined,
): HeroPhoto | undefined {
  const scrim = scrimFor(palette, frame?.range);
  if (scrim === undefined) return undefined;
  const focus = frame ? `${frame.focus.x}% ${frame.focus.y}%` : "50% 50%";
  return { focus, scrim };
}
