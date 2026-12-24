import {
  createRandom,
  dividers,
  fontOf,
  fontPairOf,
  gradientBackground,
  headingHighlights,
  headingWidthEm,
  imageTreatments,
  motionPresets,
  type Personality,
  patterns,
  type Rhythm,
  rhythms,
  type SectionTone,
  sectionTones,
  shapes,
  tokensCss,
  treatmentCss,
  typeScales,
} from "@brotasites/catalog";
import { contrastRatio } from "@brotasites/schema";
import type { Identity, Palette, SiteConfig } from "@brotasites/schema/v1.2";

// The approved identity of a 1.2 site, resolved into catalog tokens and the CSS the site ships.
// The CSS goes into a file (/assets/site.css), never inline: the sites' CSP allows styles from
// the site itself only.

export interface Theme {
  identity: Identity;
  personality: Personality;
  palette: Palette;
  rhythm: Rhythm;
  /** Ways a title may highlight a word. */
  highlights: ("italic" | "color" | "underline")[];
  /** E57 PR 3: the heading font's mean character width in em (headingWidthEm). */
  headingWidth: number;
  /** The title and text fonts, asked for early (E63) so the lines do not jump when they arrive. */
  preloadFonts: string[];
  css: string;
}

function find<T extends { id: string }>(list: readonly T[], id: string, what: string): T {
  const item = list.find((entry) => entry.id === id);
  if (!item) throw new Error(`Unknown ${what} in the identity: ${id}`);
  return item;
}

const tones: Record<SectionTone, string> = {
  base: "--bg:var(--color-background);--fg:var(--color-text);--fg-muted:var(--color-text-muted);--ornament:var(--color-accent);--button-bg:var(--color-primary);--button-fg:var(--color-on-primary);--card:var(--color-surface)",
  // E57 PR 1: the client's 3rd color, when there is one, draws the ornaments of surface bands.
  surface:
    "--bg:var(--color-surface);--fg:var(--color-text);--fg-muted:var(--color-text-muted);--ornament:var(--color-detail, var(--color-accent));--button-bg:var(--color-primary);--button-fg:var(--color-on-primary);--card:var(--color-background)",
  // Inverse and brand tones only use pairs that are already AA (text/background, onPrimary/primary).
  inverse:
    "--bg:var(--color-text);--fg:var(--color-background);--fg-muted:var(--color-background);--ornament:var(--color-background);--button-bg:var(--color-background);--button-fg:var(--color-text);--card:var(--color-text)",
  brand:
    "--bg:var(--color-primary);--fg:var(--color-on-primary);--fg-muted:var(--color-on-primary);--ornament:var(--color-on-primary);--button-bg:var(--color-on-primary);--button-fg:var(--color-primary);--card:var(--color-primary)",
};

export interface ThemeOptions {
  /** E57 PR 1: the client's 3rd brand color (1.3 sites with `brand.colorUsage`). */
  detail?: string;
  /** E57 PR 2: the logo decision of a 1.3 site with `brand.logo`. */
  logo?: LogoBrand;
}

/** E57 PR 2: how the header, menu and footer carry the logo (docs/art-direction.md, "Logo"). */
export interface LogoBrand {
  header: { background: string; text: string; buttonBg: string; buttonFg: string };
  plate: boolean;
  plateColor?: string;
  shape: "wide" | "square" | "regular";
  /** The header height in px; the footer shows it at twice that. Never above the file's own. */
  height: number;
  /** A logo without letters shows the business name beside it. */
  showName: boolean;
  /** The footer background does not suit the logo: the mark sits on a tile of the header color. */
  footerTile: boolean;
  /** The header left the site background: the current page pill mixes from its colors. */
  ownBackground: boolean;
  /**
   * E58 PR 4: a `design.footer: "unified"` config whose header colors keep 4.5:1 (text and
   * button): the footer takes them, so the logo sits on its own background.
   */
  footerColors: boolean;
}

/** E58 PR 4: the least contrast the footer keeps in the logo header's colors. */
export const FOOTER_MIN_CONTRAST = 4.5;

const LOGO_HEIGHTS = { wide: 40, square: 48, regular: 44 } as const;

interface StoredLogo {
  facts: {
    background: { kind: string; hex?: string };
    content: { color: string };
    shape: "wide" | "square" | "regular";
    height: number;
  };
  header: {
    background: string;
    text: string;
    buttonBg: string;
    buttonFg: string;
    plate: { color: string } | null;
  };
  hasText?: boolean;
}

/** E57 PR 2: the logo decision a 1.3 config recorded (only directions drawn after E57 PR 2). */
export function logoBrand(config: {
  brand?: object;
  design: Pick<SiteConfig["design"], "identity" | "overrides"> & { footer?: string };
}): LogoBrand | undefined {
  const brand = config.brand as
    | { logo?: StoredLogo; fontMatch?: { hasText: boolean | null } }
    | undefined;
  const logo = brand?.logo;
  const identity = config.design.identity;
  if (!logo || !identity) return undefined;
  const palette: Palette = { ...identity.palette, ...config.design.overrides.colors };
  const { facts, header } = logo;
  // E58 PR 4: a unified footer takes the header colors when they keep AA; otherwise, and for
  // stored configs, the footer is the inverse tone: its background is the palette's text color.
  const footerColors =
    config.design.footer === "unified" &&
    contrastRatio(header.text, header.background) >= FOOTER_MIN_CONTRAST &&
    contrastRatio(header.buttonFg, header.buttonBg) >= FOOTER_MIN_CONTRAST;
  const footer = palette.text.toUpperCase();
  const footerTile =
    !footerColors &&
    header.plate === null &&
    (facts.background.kind === "solid" && header.background === facts.background.hex
      ? footer !== header.background
      : contrastRatio(facts.content.color, footer) < 4.5);
  return {
    header: {
      background: header.background,
      text: header.text,
      buttonBg: header.buttonBg,
      buttonFg: header.buttonFg,
    },
    plate: header.plate !== null,
    ...(header.plate ? { plateColor: header.plate.color } : {}),
    shape: facts.shape,
    height: Math.min(LOGO_HEIGHTS[facts.shape], facts.height),
    showName: logo.hasText === false || brand?.fontMatch?.hasText === false,
    footerTile,
    ownBackground: header.background.toUpperCase() !== palette.background.toUpperCase(),
    footerColors,
  };
}

function logoCss(logo: LogoBrand): string {
  const { background, text, buttonBg, buttonFg } = logo.header;
  return [
    // Doubled class: wins over .tone-base on the header; the phone menu reads the same vars.
    `.site-header.logo-header{--bg:${background};--fg:${text};--fg-muted:${text};--button-bg:${buttonBg};--button-fg:${buttonFg}${logo.ownBackground ? `;--card:color-mix(in oklab,${text} 14%,${background})` : ""}}`,
    logo.plateColor ? `.mark-plate{background:${logo.plateColor}}` : "",
    logo.footerTile ? `.mark-tile{background:${background}}` : "",
    // E58 PR 4: on the site background, a rule parts the footer from the last section.
    logo.footerColors
      ? `.site-footer.logo-footer{--bg:${background};--fg:${text};--fg-muted:${text};--button-bg:${buttonBg};--button-fg:${buttonFg};--ornament:${text};--card:color-mix(in oklab,${text} 14%,${background})${logo.ownBackground ? "" : `;border-top:1px solid color-mix(in oklab,${text} 22%,transparent)`}}`
      : "",
  ].join("");
}

/**
 * E57 PR 1: the detail color a 1.3 config recorded, if any. E59 PR 2: on an evolved or contrast
 * palette only when it shows there; else the ornaments keep the accent.
 */
export function detailColor(config: { brand?: object }): string | undefined {
  const brand = config.brand as
    | { colorUsage?: { colors: { hex: string; role: string; usage?: string }[]; rule?: string } }
    | undefined;
  const detail = brand?.colorUsage?.colors.find((color) => color.role === "detail");
  const hidden = detail?.usage === "band" || detail?.usage === "decorative";
  return brand?.colorUsage?.rule && hidden ? undefined : detail?.hex;
}

/**
 * E58 PR 3: the immersive hero's measured crop center and scrim, in the stylesheet (the strict
 * CSP allows no style attribute). The schema only lets "N% N%" and the scrim steps through.
 */
function heroPhotoCss(design: SiteConfig["design"]): string {
  const photo = (design as { heroPhoto?: { focus?: unknown; scrim?: unknown } }).heroPhoto;
  if (!photo) return "";
  const focus =
    typeof photo.focus === "string" && /^\d{1,3}% \d{1,3}%$/.test(photo.focus)
      ? photo.focus
      : "50% 50%";
  const scrim = typeof photo.scrim === "number" ? Math.round(photo.scrim * 100) : 95;
  return `.hc-immersive{--hero-focus:${focus};--scrim:${Math.min(100, Math.max(45, scrim))}%}`;
}

export function resolveTheme(
  config: Pick<SiteConfig, "design">,
  options: ThemeOptions = {},
): Theme {
  const { identity, overrides } = config.design;
  if (!identity) throw new Error("O site ainda não tem uma direção aprovada.");
  const palette: Palette = { ...identity.palette, ...overrides.colors };
  const fontPair = fontPairOf(overrides.fontPair ?? identity.fontPair);
  if (!fontPair) throw new Error(`Unknown font pair: ${overrides.fontPair ?? identity.fontPair}`);
  const rhythm = find(rhythms, identity.rhythm, "rhythm");
  const treatment = find(imageTreatments, identity.imageTreatment, "photo treatment");
  const pattern = find(patterns, identity.pattern, "pattern");
  const gradient = gradientBackground(createRandom(`${config.design.seed}|gradient`), palette);

  const headingWidth = headingWidthEm(fontPair.heading);
  const css = [
    tokensCss(
      {
        palette,
        fontPair,
        scale: find(typeScales, identity.typeScale, "type scale"),
        shape: find(shapes, identity.shape, "shape"),
        motion: find(motionPresets, identity.motionPreset, "motion preset"),
        ...(identity.tuning ? { tuning: identity.tuning } : {}),
        ...(options.detail ? { detail: options.detail } : {}),
      },
      // Relative to /assets/site.css, so a site served under a sub-path still finds its fonts.
      "../fonts/",
    ),
    `:root{--heading-width:${headingWidth}}`,
    heroPhotoCss(config.design),
    ...Object.entries(tones).map(([tone, vars]) => `.tone-${tone}{${vars}}`),
    pattern.background === "none"
      ? ""
      : `.section.has-pattern,.hero-art.has-pattern{background:${pattern.background},var(--bg)}`,
    // Doubled class: this file loads before the page's own CSS, where .section sets a plain background.
    `.gradient-bg.gradient-bg{background:${gradient.background}}.gradient-bg::after{${gradient.grain}}`,
    // Every treatment ships (about 2 KB): some variants frame their photos their own way.
    treatmentCss(treatment),
    ...imageTreatments.filter((item) => item.id !== treatment.id).map((item) => item.css),
    ...(options.logo ? [logoCss(options.logo)] : []),
  ].join("\n");

  return {
    identity,
    personality: identity.personality,
    palette,
    rhythm,
    highlights: headingHighlights(fontPair),
    headingWidth,
    preloadFonts: [...new Set([fontPair.heading, fontPair.body])].flatMap((id) => {
      const upright = fontOf(id).files.find((file) => file.style === "normal");
      return upright ? [`${id}/${upright.file}`] : [];
    }),
    css,
  };
}

/** Tone of each enabled section after the hero. */
export function tonesFor(theme: Theme, count: number): SectionTone[] {
  return sectionTones(theme.rhythm, count);
}

export function dividerFor(theme: Theme) {
  return find(dividers, theme.identity.dividerStyle, "divider");
}

/**
 * E57 PR 5: on rich sections the tones alternate (a section never repeats the tone before it;
 * the hero is on the base tone) and the closing call sits on the brand tone (the client's exact
 * primary color), or on the base tone for the poster, which paints its own; no neighbor shares it.
 */
export function richTones(
  tones: readonly SectionTone[],
  ids: readonly string[],
  /** The tone the closing call draws: brand, or base for a variant that paints its own. */
  closing: SectionTone = "brand",
): SectionTone[] {
  const out = [...tones];
  const at = ids.indexOf("cta-final");
  if (at >= 0 && at < out.length) {
    out[at] = closing;
    for (const near of [at - 1, at + 1]) {
      if (out[near] === "brand" || out[near] === closing) {
        out[near] = closing === "surface" ? "base" : "surface";
      }
    }
  }
  let previous: SectionTone = "base";
  out.forEach((tone, index) => {
    if (index !== at && tone === previous) {
      out[index] = previous === "base" ? "surface" : "base";
    }
    previous = out[index] as SectionTone;
  });
  return out;
}
