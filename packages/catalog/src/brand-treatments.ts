import { contrastRatio } from "@brotasites/schema";
import type { Palette } from "@brotasites/schema/v1.2";
import { cvdIssues } from "./cvd.js";
import {
  exactBrandPalette,
  fitAroundBrand,
  isExactBrandPalette,
  pageMode,
  uniqueBrandColors,
} from "./exact-brand.js";
import { hexToOklch, type Oklch, oklchToHex } from "./oklch.js";
import {
  enforceContrast,
  fixCvd,
  type PaletteMode,
  type PaletteOptions,
  personalityPalettes,
} from "./palette.js";

// E59 PR 2 (docs/art-direction.md, "Brand colors"): what each direction does with the colors the
// client chose. "exact" ("Do seu jeito") is exact-brand.ts. "evolved" ("Um passo além") keeps the
// hue and moves the rest. "contrast" ("Outro caminho") takes the opposite mode on a new base,
// with a chosen color exact and visible.

export const brandRules = ["exact", "evolved", "contrast"] as const;
export type BrandRule = (typeof brandRules)[number];

/** The most the evolved primary may turn from the client's 1st color. */
export const MAX_EVOLVED_HUE = 15;
/** An evolved gray, black or white brand stays under this chroma. */
const MAX_EVOLVED_GRAY = 0.05;
/** Under this chroma a color is a gray: it has no hue to keep. */
const GRAY = 0.02;
/** Buttons, bands and ornaments against the page (WCAG 1.4.11). */
const VISIBLE = 3;

/** Least distance between two palettes of a round (`paletteDistance`). */
export const MIN_PALETTE_DISTANCE = 0.06;

/** How much of a page each role covers, roughly; together 1. */
const areas = { background: 0.4, primary: 0.3, surface: 0.15, accent: 0.15 } as const;

const wrap = (hue: number) => ((hue % 360) + 360) % 360;
/** The hue a gray brand's pages take: the personality's own, or stone where it has none. */
const stoneHue = (personality: PaletteOptions["personality"]) =>
  personalityPalettes[personality].neutralHue || 75;
const isGray = (color: Oklch) => color.c < GRAY;
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
const hex = (l: number, c: number, h: number) => oklchToHex({ l, c, h: wrap(h) });

function colorDistance(a: string, b: string): number {
  const [x, y] = [hexToOklch(a), hexToOklch(b)];
  const chord = x.c ** 2 + y.c ** 2 - 2 * x.c * y.c * Math.cos(((x.h - y.h) * Math.PI) / 180);
  return Math.sqrt((x.l - y.l) ** 2 + Math.max(0, chord));
}

/** Distance between two palettes in OKLCH, each role weighted by the area it covers. */
export function paletteDistance(a: Palette, b: Palette): number {
  return (Object.keys(areas) as (keyof typeof areas)[]).reduce(
    (sum, role) => sum + areas[role] * colorDistance(a[role], b[role]),
    0,
  );
}

function evolvedPalette(options: PaletteOptions, mode: PaletteMode): Palette {
  const [lead, support] = uniqueBrandColors(options.brandColors ?? []).map(hexToOklch) as [
    Oklch,
    Oklch?,
  ];
  const neutralHue = stoneHue(options.personality);
  const gray = isGray(lead);
  const turn = options.random.range(6, 11) * (options.random.next() < 0.5 ? -1 : 1);
  const evolve = (color: Oklch): Oklch => {
    // Lighter if it was deep, deeper if it was light: always a tone the client did not pick, on
    // the side AA leaves room (a light page wants a deep button, a dark page a pale one).
    const l = color.l + (color.l < (mode === "light" ? 0.4 : 0.7) ? 0.16 : -0.14);
    if (isGray(color)) return { l, c: 0.03, h: neutralHue };
    // A yellow that turns toward green looks sick when it darkens: it always turns to orange.
    const side = color.h > 55 && color.h < 115 ? -Math.abs(turn) : turn;
    return { l, c: Math.min(0.2, Math.max(0.04, color.c * 1.15)), h: wrap(color.h + side) };
  };
  const primary = evolve(lead);
  const neighbor = gray ? neutralHue : primary.h + 30;
  const accent = support
    ? evolve(support)
    : { l: mode === "light" ? 0.6 : 0.8, c: 0.13, h: neighbor };
  const light = mode === "light";
  // A gray brand gets paper, not a colored page.
  const tint = gray ? 0.5 : 1;
  const palette: Palette = {
    background: light ? hex(0.95, 0.035 * tint, neighbor) : hex(0.21, 0.04 * tint, neighbor),
    surface: light ? hex(0.905, 0.055 * tint, neighbor) : hex(0.27, 0.05 * tint, neighbor),
    text: light ? hex(0.22, 0.03, primary.h) : hex(0.96, 0.015, neighbor),
    textMuted: light ? hex(0.42, 0.035, primary.h) : hex(0.8, 0.025, neighbor),
    primary: oklchToHex(primary),
    onPrimary: "#FFFFFF",
    accent: oklchToHex({ ...accent, h: wrap(accent.h) }),
  };
  return fixCvd(enforceContrast(palette));
}

/** The page is `page` (a chosen color or a new base); everything else is built on it. */
function onPage(page: string, primary: string, accentHue: number, mode: PaletteMode): Palette {
  const base = hexToOklch(page);
  const light = mode === "light";
  // A mid-tone page has its bands on the far side of the text, or neither band would read.
  const step = light ? (base.l > 0.95 ? -0.045 : 0.04) : base.l > 0.38 ? -0.06 : 0.06;
  return {
    background: page,
    surface: oklchToHex({ ...base, l: base.l + step }),
    text: light ? hex(0.2, 0.03, base.h) : hex(0.97, 0.015, base.h),
    textMuted: light ? hex(0.4, 0.04, base.h) : hex(0.84, 0.03, base.h),
    primary,
    onPrimary: "#FFFFFF",
    accent: light ? hex(0.5, 0.13, accentHue) : hex(0.82, 0.12, accentHue),
  };
}

function contrastPalette(options: PaletteOptions, mode: PaletteMode): Palette {
  const neutralHue = stoneHue(options.personality);
  const brand = uniqueBrandColors(options.brandColors ?? []);
  const lead = hexToOklch(brand[0] as string);
  const hueOf = (color: Oklch) => (isGray(color) ? neutralHue : color.h);
  // The hue of a new base: the 1st color's when another one leads, its complement when alone.
  const baseHue = (chosen: string) => {
    const other = brand.map(hexToOklch).find((c, i) => brand[i] !== chosen && !isGray(c));
    if (other) return other.h;
    const own = hexToOklch(chosen);
    return isGray(own) ? neutralHue : own.h + 180;
  };
  const light = mode === "light";
  const base = (hue: number) => (light ? hex(0.92, 0.06, hue) : hex(0.25, 0.06, hue));
  const ink = (hue: number, step = 0) =>
    light ? hex(0.33 + step, 0.09, hue) : hex(0.92 - step, 0.08, hue);
  const palettes: Palette[] = [];
  const add = (palette: Palette) => {
    palettes.push(fixCvd(fitAroundBrand(palette, [palette.primary], mode)));
  };

  // 1. Two chosen colors that read together: one is the page, the other its buttons and bands.
  for (const page of brand) {
    const textColor = light ? "#111111" : "#FFFFFF";
    if (pageMode(page) !== mode || contrastRatio(textColor, page) < 7) continue;
    for (const button of brand) {
      if (button !== page && contrastRatio(button, page) >= VISIBLE) {
        add(onPage(page, button, hueOf(hexToOklch(button)) + 30, mode));
      }
    }
  }
  // 2. A chosen color as the button and the closing band, on a new base.
  for (const button of [...brand.slice(1), brand[0] as string]) {
    const page = base(baseHue(button));
    if (contrastRatio(button, page) < VISIBLE) continue;
    add(onPage(page, button, hueOf(hexToOklch(button)) + 30, mode));
  }
  // 3. The color cannot be a button on this side: it is the page.
  for (const page of brand) {
    if (pageMode(page) === mode) add(onPage(page, ink(hueOf(lead) + 180), hueOf(lead) + 60, mode));
  }
  // 4. The client forced the mode of "Do seu jeito": a new leading color, the chosen one the accent.
  for (const accent of brand) {
    const page = base(baseHue(accent));
    if (contrastRatio(accent, page) < VISIBLE) continue;
    // The chosen accent cannot move, so the leading color takes the tone a color-blind reader
    // tells from it.
    const tones = [0, 0.08, -0.08, 0.14].map((step) =>
      enforceContrast({ ...onPage(page, ink(baseHue(accent), step), 0, mode), accent }),
    );
    const apart = tones.find((tone) => !cvdIssues(tone).some((i) => i.startsWith("primary and")));
    palettes.push(apart ?? (tones[0] as Palette));
  }

  const opposite: PaletteMode = options.keepMode ? mode : light ? "dark" : "light";
  const others = options.apartFrom?.length
    ? options.apartFrom
    : [exactBrandPalette(options, opposite)];
  const holds = palettes
    .filter(
      (palette) =>
        contrastRatio(palette.primary, palette.background) >= VISIBLE &&
        !brandRuleBroken("contrast", brand, palette),
    )
    .map((palette) => ({
      palette,
      distance: Math.min(...others.map((other) => paletteDistance(palette, other))),
    }));
  // Never empty: a color too deep (or too pale) for a button on this side works as the page.
  const far =
    holds.find((item) => item.distance >= MIN_PALETTE_DISTANCE) ??
    holds.reduce((a, b) => (b.distance > a.distance ? b : a));
  return far.palette;
}

/** The palette of a direction built around the client's chosen colors. */
export function brandPalette(rule: BrandRule, options: PaletteOptions, mode: PaletteMode): Palette {
  if (rule === "evolved") return evolvedPalette(options, mode);
  if (rule === "contrast") return contrastPalette(options, mode);
  return exactBrandPalette(options, mode);
}

/** The chosen colors a contrast palette shows exactly: the page, or 3:1 or more against it. */
export function visibleBrandColors(brandColors: readonly string[], palette: Palette): string[] {
  return uniqueBrandColors(brandColors).filter(
    (color) =>
      color === palette.background ||
      ((color === palette.primary || color === palette.accent) &&
        contrastRatio(color, palette.background) >= VISIBLE),
  );
}

/** What breaks a direction's color rule, in pt-BR for the team, or undefined. */
export function brandRuleBroken(
  rule: BrandRule,
  brandColors: readonly string[],
  palette: Palette,
): string | undefined {
  const [first] = uniqueBrandColors(brandColors);
  if (!first) return undefined;
  if (rule === "exact") {
    return isExactBrandPalette(brandColors, palette)
      ? undefined
      : `a paleta não usa ${first} exatamente.`;
  }
  if (rule === "contrast") {
    return visibleBrandColors(brandColors, palette).length > 0
      ? undefined
      : `nenhuma cor do cliente (${uniqueBrandColors(brandColors).join(", ")}) aparece exata.`;
  }
  const [lead, primary] = [hexToOklch(first), hexToOklch(palette.primary)];
  const kept = isGray(lead)
    ? primary.c <= MAX_EVOLVED_GRAY
    : hueGap(lead.h, primary.h) <= MAX_EVOLVED_HUE;
  return kept ? undefined : `a cor principal ${palette.primary} se afastou demais de ${first}.`;
}
