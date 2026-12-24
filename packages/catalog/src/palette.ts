import { contrastRatio } from "@brotasites/schema";
import type { Palette } from "@brotasites/schema/v1.2";
import { type BrandRule, brandPalette } from "./brand-treatments.js";
import type { Climate } from "./climates.js";
import { cvdIssues } from "./cvd.js";
import { ensureContrast, hexToOklch, type Oklch, oklchToHex } from "./oklch.js";
import { type PaletteMode, personalityPalettes, type Tone } from "./palette-recipes.js";
import type { Personality } from "./personality.js";
import type { Random } from "./random.js";

export * from "./palette-recipes.js";

// Palette generation in OKLCH: a recipe per personality sets the lightness and chroma of each
// role; the hue comes from the client's brand color or from the seed. Contrast is then
// enforced, so every palette that leaves this module passes WCAG AA:
// - text on background and on surface: 7:1 when reachable, never under 4.5:1;
// - muted text on background and surface, and onPrimary on primary: 4.5:1;
// - primary and accent against the background: 3:1 (buttons and ornaments, WCAG 1.4.11).

/**
 * E56 PR 6a: how the accent's hue relates to the primary's. Recipes whose accent has a fixed hue
 * (a gold, a charcoal) keep it whatever the harmony: the hue is the personality's signature.
 */
export const harmonies = [
  "analoga",
  "complementar",
  "triade",
  "dividida",
  "monocromatica",
] as const;
export type Harmony = (typeof harmonies)[number];

const harmonyShift: Record<Harmony, number> = {
  analoga: 30,
  complementar: 180,
  triade: 120,
  dividida: 150,
  monocromatica: 0,
};

/** How often each personality uses each harmony (engine draws; the art director sees them). */
export const harmonyWeights: Record<Personality, readonly (readonly [Harmony, number])[]> = {
  acolhedor: [
    ["analoga", 3],
    ["dividida", 1],
    ["monocromatica", 1],
  ],
  elegante: [
    ["monocromatica", 3],
    ["analoga", 2],
    ["complementar", 1],
  ],
  moderno: [
    ["complementar", 2],
    ["dividida", 2],
    ["triade", 1],
    ["analoga", 1],
  ],
  robusto: [
    ["monocromatica", 2],
    ["analoga", 2],
    ["complementar", 1],
  ],
  ousado: [
    ["triade", 2],
    ["complementar", 2],
    ["dividida", 2],
  ],
};

export interface PaletteOptions {
  personality: Personality;
  random: Random;
  mode?: PaletteMode;
  /** The client's brand colors; the first one leads. */
  brandColors?: readonly string[];
  /** Rotate the brand hue by this many degrees (`evolucao` direction); 0 keeps it. */
  hueShift?: number;
  /** Keep the first brand color exactly as the primary (`fiel-a-marca`). */
  keepBrandColor?: boolean;
  /** E56 PR 6a: the accent's relation to the primary; the recipe's own shift when omitted. */
  harmony?: Harmony;
  /**
   * E57, E59: the client chose these colors, and this is what the direction does with them
   * (`brand-treatments.ts`). Without it the palette only takes a hue from them.
   */
  brandRule?: BrandRule;
  /** E62 PR 2: the page to build when the client chose no color; it brings its own mode. */
  climate?: Climate;
  /** E57 PR 1: the client asked for this mode ("Mais claro", "Mais escuro"): never flipped. */
  keepMode?: boolean;
  /** E59 PR 2: the palettes of the round so far; the "contrast" rule stands apart from them. */
  apartFrom?: readonly Palette[];
}

const wrap = (hue: number) => ((hue % 360) + 360) % 360;

export function tone(spec: Tone, hue: number): string {
  const color: Oklch = {
    l: spec.l,
    c: spec.c,
    h: wrap(spec.fixedHue ?? hue + (spec.hueShift ?? 0)),
  };
  return oklchToHex(color);
}

/** Applies the contrast floors to any palette (also used after client overrides). */
export function enforceContrast(palette: Palette): Palette {
  const { background, surface } = palette;
  let text = ensureContrast(palette.text, background, 7);
  if (contrastRatio(text, background) < 4.5) text = ensureContrast(text, background, 4.5);
  text = ensureContrast(text, surface, 4.5);
  let textMuted = ensureContrast(palette.textMuted, background, 4.5);
  textMuted = ensureContrast(textMuted, surface, 4.5);
  // Buttons: on a light page the button is dark with white text, on a dark page the reverse.
  // Both rules then push the primary the same way, so they can always be met together.
  const lightPage = contrastRatio("#111111", background) > contrastRatio("#FFFFFF", background);
  const onPrimary = lightPage ? "#FFFFFF" : "#111111";
  let primary = ensureContrast(palette.primary, background, 3);
  primary = ensureContrast(primary, onPrimary, 4.5);
  const accent = ensureContrast(palette.accent, background, 3);
  return { background, surface, text, textMuted, primary, onPrimary, accent };
}

/** A palette for a personality, from the brand color or the seed; always passes AA. */
export function generatePalette(options: PaletteOptions): Palette {
  const { personality, random } = options;
  const config = personalityPalettes[personality];
  const mode = options.mode && config.modes.includes(options.mode) ? options.mode : config.modes[0];
  const recipe =
    options.climate?.recipe ?? (mode === "dark" ? config.dark : config.light) ?? config.light;
  const brand = options.brandColors?.[0];
  if (brand && options.brandRule) {
    // "contrast" inverts whatever the personality: it brings its own light and dark bases.
    const wanted = options.brandRule === "contrast" ? options.mode : mode;
    return brandPalette(options.brandRule, options, wanted ?? "light");
  }

  let hue: number;
  if (brand) {
    const color = hexToOklch(brand);
    // A gray brand color has no hue worth following: use the personality's neutral hue.
    hue = color.c < 0.02 ? config.neutralHue : color.h;
  } else {
    const [from, to] = random.pick(options.climate?.hues ?? config.hues);
    hue = random.range(from, to);
  }
  // A climate's own hues were chosen for its page: only a hue taken from a logo or photo turns.
  hue = wrap(hue + (options.climate && !brand ? 0 : (options.hueShift ?? 0)));

  const palette: Palette = {
    background: tone(recipe.background, hue),
    surface: tone(recipe.surface, hue),
    text: tone(recipe.text, hue),
    textMuted: tone(recipe.textMuted, hue),
    primary: tone(recipe.primary, hue),
    onPrimary: "#FFFFFF",
    accent: tone(accentTone(recipe.accent, options.harmony), hue),
  };
  if (brand && options.keepBrandColor && !options.hueShift) {
    palette.primary = brand.toUpperCase();
    const second = options.brandColors?.[1];
    if (second) palette.accent = second.toUpperCase();
  }
  return fixCvd(enforceContrast(palette));
}

export function accentTone(spec: Tone, harmony: Harmony | undefined): Tone {
  if (!harmony || spec.fixedHue !== undefined) return spec;
  return { ...spec, hueShift: harmonyShift[harmony] };
}

/**
 * E56 PR 6a: moves the accent's lightness away from the primary until a color-blind visitor
 * tells them apart, keeping 3:1 on the background; then a same-hue accent; then the text color,
 * which always stands apart from the primary.
 */
export function fixCvd(palette: Palette): Palette {
  // Only the primary and accent pair is the accent's to fix; a primary that merges with the
  // background is not changed here (AA already keeps them 3:1 apart).
  const accentIssues = (candidate: Palette) =>
    cvdIssues(candidate).filter((issue) => issue.startsWith("primary and accent"));
  if (accentIssues(palette).length === 0) return palette;
  const accent = hexToOklch(palette.accent);
  const primaryL = hexToOklch(palette.primary).l;
  const directions = accent.l >= primaryL ? [1, -1] : [-1, 1];
  for (const direction of directions) {
    for (let step = 1; step <= 12; step++) {
      const l = accent.l + direction * step * 0.04;
      if (l <= 0.02 || l >= 0.99) break;
      const candidate = {
        ...palette,
        accent: ensureContrast(oklchToHex({ ...accent, l }), palette.background, 3),
      };
      if (accentIssues(candidate).length === 0) return candidate;
    }
  }
  // Last resort: the text color, kept only when it does stand apart; else the palette as it was.
  const text = { ...palette, accent: palette.text };
  return accentIssues(text).length < accentIssues(palette).length ? text : palette;
}
