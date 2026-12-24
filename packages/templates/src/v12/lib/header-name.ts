import { fontPairOf, headingWidthEm } from "@brotasites/catalog";
import type { SiteConfig } from "@brotasites/schema/v1.2";
import { isFine, phoneLabel } from "./fine";
import type { LogoBrand } from "./theme";

// The business name in the header wraps only between words. On a phone it shares the row with the
// menu and the contact button, so its size follows from its longest word: the name shrinks until
// that word fits. Before it gets hard to read it gives up the monogram (or sits under the logo),
// and a word that would still need less than 12 px gets a row of its own. site.css (".has-name") does the sizing from the variables computed here.

/**
 * Width of a character against its font's mean (headingWidthEm), measured in Chromium on every
 * heading font of the catalog: about the widest average of each group, so a word is never
 * estimated short. Re-measure when a font is added.
 */
function charWeight(char: string): number {
  if (/[MW]/.test(char)) return 2.25;
  if (/[mw]/.test(char)) return 1.87;
  if (/[fijlrtIí.,'’!|]/.test(char)) return 0.68;
  if (/[CÇDGOÓÔÕQ]/.test(char)) return 1.85;
  return /[\p{Lu}&@%]/u.test(char) ? 1.6 : 1.2;
}

/** Room for words made of a group's widest letters. */
const SLACK = 1.04;
/** The mean width of the body fonts at the button's bold weight, measured the same way. */
const BUTTON_CHAR_EM = 0.5;

/** Estimated width of the longest word of a text, in em. */
export function longestWordEm(text: string, meanEm: number): number {
  const widths = text
    .trim()
    .split(/[^\S\u00a0]+/)
    .map((word) => [...word].reduce((sum, char) => sum + charWeight(char), 0));
  return Math.round(Math.max(1, ...widths) * meanEm * SLACK * 100) / 100;
}

/** Below this the name is hard to read beside a mark: the mark gives way first. */
const READABLE_PX = 14;
/** The smallest name (0.75rem in site.css): below it the name takes a row of its own. */
const SMALLEST_PX = 12;

/** The widest logo of each shape (220, 48 x 1.3 and 44 x 2.5), with its plate and gap. */
const LOGO_SIDE_PX = { wide: 242, square: 85, regular: 132 } as const;

export interface HeaderName {
  /** Goes into /assets/site.css: the sites' CSP allows no style attribute. */
  css: string;
  classes: string[];
}

/** How the header fits the name, or null when it shows a logo alone. */
export function headerName(
  config: Pick<SiteConfig, "business" | "design" | "navigation">,
  { hasLogo, logo, hasMenu = false }: { hasLogo: boolean; logo?: LogoBrand; hasMenu?: boolean },
): HeaderName | null {
  const { identity, overrides } = config.design;
  if (!identity || (hasLogo && !logo?.showName)) return null;
  const heading = fontPairOf(overrides.fontPair ?? identity.fontPair)?.heading ?? "";
  const nameEm = longestWordEm(config.business.name, headingWidthEm(heading));
  const ctaEm = longestWordEm(
    // E63: that button never breaks, so its words count together.
    isFine(config) ? phoneLabel(config).replace(/\s+/g, "\u00a0") : config.navigation.ctaLabel,
    BUTTON_CHAR_EM,
  );
  const wide = hasLogo && logo?.shape === "wide";
  const monogram = identity.markStyle.startsWith("monogram-");
  // The mark and its gap, in px: the logo at its widest (docs/art-direction.md, "Logo") and a
  // plate, or a monogram.
  const side = hasLogo && logo ? LOGO_SIDE_PX[logo.shape] : monogram ? 50 : 0;

  // The same sum as --name-room in site.css, on a given screen.
  const layoutAt = (screen: number): "row" | "tight" | null => {
    const button = ctaEm * 13.6 + (screen < 360 ? 28 : 36);
    const room = screen - 32 - (hasMenu ? 52 : 0) - 8 - button;
    if (room / nameEm < SMALLEST_PX) return "row";
    return side > 0 && (wide || (room - side) / nameEm < READABLE_PX) ? "tight" : null;
  };
  // "-small" classes act under 360 px only, the others on every phone (site.css).
  const phone = layoutAt(360);
  const small = layoutAt(320);
  return {
    css: `:root{--name-word:${nameEm};--cta-word:${ctaEm};--mark-side:${side}px}`,
    classes: [
      "has-name",
      ...(hasMenu ? ["has-menu"] : []),
      ...(phone ? [`name-${phone}`] : []),
      ...(small && small !== phone ? [`name-${small}-small`] : []),
    ],
  };
}
