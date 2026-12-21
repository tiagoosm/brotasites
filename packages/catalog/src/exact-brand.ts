import { contrastRatio } from "@brotasites/schema";
import type { Palette } from "@brotasites/schema/v1.2";
import { cvdIssues } from "./cvd.js";
import { ensureContrast, hexToOklch, oklchToHex } from "./oklch.js";
import {
  accentTone,
  fixCvd,
  type PaletteMode,
  type PaletteOptions,
  type PaletteRecipe,
  personalityPalettes,
  type Tone,
  tone,
} from "./palette.js";

// E57 PR 1 (docs/art-direction.md, "Brand colors"): when the client chose colors, they stay
// exact in "Do seu jeito" (every direction before E59, brand-treatments.ts). The 1st is the primary, the 2nd the accent (support), the 3rd a
// detail. Background, surface and text are neutrals with at most a hint of the brand hue, and
// contrast is reached by moving them and `onPrimary`, never the client's colors. A color that
// cannot reach a role is used elsewhere, and `brandColorUsage` says where.

/** Neutrals keep at most this chroma: a hint of the brand hue, never a second brand color. */
export const NEUTRAL_CHROMA = 0.012;
/** The primary must reach this on the page background to be a button or a large word. */
const PRIMARY_ON_PAGE = 3;

export type BrandColorRole = "primary" | "support" | "detail";
/** text: 4.5:1 on the page; button: 3:1; band: a filled area with onPrimary; decorative: ornaments. */
export type BrandColorUse = "text" | "button" | "band" | "decorative";

export interface BrandColorUsage {
  colors: { hex: string; role: BrandColorRole; usage: BrandColorUse }[];
  /** The client's primary and support merge for a color-blind visitor: kept, never the only signal. */
  cvdMerge: boolean;
  /** E59 PR 2: absent when the palette holds the colors exactly. */
  rule?: "evolved" | "contrast";
}

const roles: BrandColorRole[] = ["primary", "support", "detail"];

/** The chosen colors, uppercase, without repeats, at most 3. */
export function uniqueBrandColors(brandColors: readonly string[]): string[] {
  return [...new Set(brandColors.map((hex) => hex.toUpperCase()))].slice(0, 3);
}

/** True when the palette holds the chosen colors exactly (1st primary, 2nd accent). */
export function isExactBrandPalette(brandColors: readonly string[], palette: Palette): boolean {
  const [primary, support] = uniqueBrandColors(brandColors);
  if (!primary) return false;
  return palette.primary === primary && (!support || palette.accent === support);
}

/** The color a display word may take: the primary when it reads on the page, else the text. */
export function primaryTextColor(palette: Palette): string {
  return contrastRatio(palette.primary, palette.background) >= PRIMARY_ON_PAGE
    ? palette.primary
    : palette.text;
}

/** Where each chosen color can go on this palette, and whether the first two merge under CVD. */
export function brandColorUsage(
  brandColors: readonly string[],
  palette: Palette,
  rule: "exact" | "evolved" | "contrast" = "exact",
): BrandColorUsage {
  const unique = uniqueBrandColors(brandColors);
  const colors = unique.map((hex, index) => {
    const ratio = contrastRatio(hex, palette.background);
    const usage: BrandColorUse =
      ratio >= 4.5
        ? "text"
        : ratio >= PRIMARY_ON_PAGE
          ? "button"
          : index === 0 || hex === palette.background
            ? "band"
            : "decorative";
    return { hex, role: roles[index] as BrandColorRole, usage };
  });
  const [primary, support] = unique;
  const cvdMerge =
    Boolean(primary && support) &&
    cvdIssues({
      primary: primary as string,
      accent: support as string,
      background: palette.background,
    }).some((issue) => issue.startsWith("primary and accent"));
  return { colors, cvdMerge, ...(rule === "exact" ? {} : { rule }) };
}

/** `onPrimary`: white or near-black, whichever reads better; pure black when neither reaches AA. */
function textOn(primary: string): string {
  const best = ["#FFFFFF", "#111111"].reduce((a, b) =>
    contrastRatio(b, primary) > contrastRatio(a, primary) ? b : a,
  );
  return contrastRatio(best, primary) >= 4.5 ? best : "#000000";
}

/** Light or dark, read from a background: whichever of near-black or white text reads better. */
export function pageMode(background: string): PaletteMode {
  return contrastRatio("#111111", background) > contrastRatio("#FFFFFF", background)
    ? "light"
    : "dark";
}

/**
 * Places the brand colors and moves only their neighbors: `onPrimary`; the background (and
 * the surface with it) toward white on a light page or black on a dark one until the primary
 * reaches 3:1; then the text colors on the final neutrals. The brand colors never move.
 */
export function fitAroundBrand(
  palette: Palette,
  brand: readonly string[],
  mode: PaletteMode,
): Palette {
  const [primary, support] = uniqueBrandColors(brand);
  const next: Palette = { ...palette, primary: primary ?? palette.primary };
  if (support) next.accent = support;
  next.onPrimary = textOn(next.primary);

  const bg = hexToOklch(next.background);
  const surface = hexToOklch(next.surface);
  const gap = surface.l - bg.l;
  const direction = mode === "light" ? 1 : -1;
  const limit = mode === "light" ? 1 : 0.1;
  for (let l = bg.l; contrastRatio(next.primary, next.background) < PRIMARY_ON_PAGE; ) {
    l += direction * 0.01;
    if ((direction > 0 && l > limit) || (direction < 0 && l < limit)) break;
    next.background = oklchToHex({ ...bg, l });
    next.surface = oklchToHex({ ...surface, l: Math.min(1, Math.max(0, l + gap)) });
  }

  let text = ensureContrast(next.text, next.background, 7);
  if (contrastRatio(text, next.background) < 4.5) text = ensureContrast(text, next.background, 4.5);
  next.text = ensureContrast(text, next.surface, 4.5);
  next.textMuted = ensureContrast(
    ensureContrast(next.textMuted, next.background, 4.5),
    next.surface,
    4.5,
  );
  // A generated accent (one brand color) keeps 3:1 like any ornament; a chosen one stays.
  if (!support) next.accent = ensureContrast(next.accent, next.background, 3);
  return next;
}

function neutral(spec: Tone, hue: number): string {
  return oklchToHex({
    l: spec.l,
    c: Math.min(spec.c, NEUTRAL_CHROMA),
    h: ((hue % 360) + 360) % 360,
  });
}

function draft(
  recipe: PaletteRecipe,
  hue: number,
  options: PaletteOptions,
  brand: string[],
): Palette {
  return {
    background: neutral(recipe.background, hue),
    surface: neutral(recipe.surface, hue),
    text: neutral(recipe.text, hue),
    textMuted: neutral(recipe.textMuted, hue),
    primary: brand[0] as string,
    onPrimary: "#FFFFFF",
    accent: brand[1] ?? tone(accentTone(recipe.accent, options.harmony), hue),
  };
}

/** `generatePalette` with the exact rule: the direction's mode, or the other one when it reads better. */
export function exactBrandPalette(options: PaletteOptions, mode: PaletteMode): Palette {
  const config = personalityPalettes[options.personality];
  const brand = uniqueBrandColors(options.brandColors ?? []);
  const lead = hexToOklch(brand[0] as string);
  const hue = lead.c < 0.02 ? config.neutralHue : lead.h;
  const build = (which: PaletteMode) => {
    const recipe = (which === "dark" ? config.dark : config.light) ?? config.light;
    const fitted = fitAroundBrand(draft(recipe, hue, options, brand), brand, which);
    // A generated accent still goes through the color-blind check; a chosen one is recorded.
    return brand[1] ? fitted : fixCvd(fitted);
  };
  const palette = build(mode);
  if (contrastRatio(palette.primary, palette.background) >= PRIMARY_ON_PAGE) return palette;
  const other: PaletteMode = mode === "light" ? "dark" : "light";
  if (options.keepMode || !config.modes.includes(other)) return palette;
  const flipped = build(other);
  return contrastRatio(flipped.primary, flipped.background) >= PRIMARY_ON_PAGE ? flipped : palette;
}
