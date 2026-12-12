import { contrastRatio, luminance } from "@brotasites/schema";
import type { Palette } from "@brotasites/schema/v1.2";

// E57 PR 2 (docs/art-direction.md, "Logo"): the header follows the client's logo. One pure rule,
// read by the build (stored in brand.logo), the templates and the reviewer (re-derived).

/** What the header needs from the measured logo (the generator's LogoFacts fits this). */
export interface LogoFactsLike {
  background:
    | { kind: "solid"; hex: string }
    | { kind: "transparent" }
    | { kind: "complex"; border: string };
  content: { tone: "light" | "dark" | "mixed"; color: string };
  shape: "wide" | "square" | "regular";
}

export interface LogoHeaderDecision {
  background: string;
  /** #111111 or white; pure black on a mid-tone where neither reaches 4.5:1. */
  text: "#111111" | "#FFFFFF" | "#000000";
  buttonBg: string;
  buttonFg: string;
  /** A complex or photo logo sits on a rounded plate of its own border color. */
  plate: { color: string } | null;
  /** site: the site's own header; logo: the logo's background; picked: a candidate that reads. */
  source: "site" | "logo" | "picked";
}

export type LogoPalette = Pick<
  Palette,
  "background" | "surface" | "text" | "primary" | "accent" | "onPrimary"
>;

export const LOGO_TEXT_RATIO = 4.5;
export const LOGO_BUTTON_RATIO = 3;
/** The floor of the reviewer's check: under this the logo does not read on its header. */
export const LOGO_READ_RATIO = 3;

const upper = (hex: string) => hex.toUpperCase();

function finish(
  background: string,
  palette: LogoPalette,
  source: LogoHeaderDecision["source"],
  plate: LogoHeaderDecision["plate"] = null,
): LogoHeaderDecision {
  const bg = upper(background);
  const soft = contrastRatio(bg, "#111111") >= contrastRatio(bg, "#FFFFFF") ? "#111111" : "#FFFFFF";
  // A mid-tone logo color (#3A7BD5, #2E8B57) reaches 4.5:1 only with pure black.
  const text =
    contrastRatio(bg, soft) < LOGO_TEXT_RATIO &&
    contrastRatio(bg, "#000000") > contrastRatio(bg, soft)
      ? "#000000"
      : soft;
  const primaryReads = contrastRatio(palette.primary, bg) >= LOGO_BUTTON_RATIO;
  return {
    background: bg,
    text,
    buttonBg: primaryReads ? upper(palette.primary) : text,
    buttonFg: primaryReads ? upper(palette.onPrimary) : bg,
    plate,
    source,
  };
}

/** The header decision for a logo on a palette (spec: E57 PR 2, "Header decision"). */
export function logoHeader(facts: LogoFactsLike, palette: LogoPalette): LogoHeaderDecision {
  const main = facts.content.color;
  const site = palette.background;
  const background = facts.background;
  if (background.kind === "complex") {
    return finish(site, palette, "site", { color: upper(background.border) });
  }
  if (background.kind === "solid") {
    const nearWhite = luminance(background.hex) >= 0.9;
    if (nearWhite && contrastRatio(main, site) >= LOGO_TEXT_RATIO) {
      return finish(site, palette, "site");
    }
    return finish(background.hex, palette, "logo");
  }
  if (contrastRatio(main, site) >= LOGO_TEXT_RATIO) return finish(site, palette, "site");
  const candidates = [
    palette.surface,
    palette.text,
    palette.primary,
    palette.accent,
    "#FFFFFF",
    "#111111",
  ];
  const picked = candidates.find((color) => contrastRatio(main, color) >= LOGO_TEXT_RATIO);
  if (picked) return finish(picked, palette, "picked");
  const black = contrastRatio(main, "#000000") >= contrastRatio(main, "#FFFFFF");
  return finish(black ? "#000000" : "#FFFFFF", palette, "picked");
}

/**
 * Whether the logo reads where it sits: on its plate, or on its own solid color, it is the
 * client's own design; otherwise its main color reaches 3:1 on the header.
 */
export function logoReads(decision: LogoHeaderDecision, facts: LogoFactsLike): boolean {
  if (facts.background.kind === "complex") return decision.plate !== null;
  if (facts.background.kind === "solid" && upper(facts.background.hex) === decision.background) {
    return true;
  }
  return contrastRatio(facts.content.color, decision.background) >= LOGO_READ_RATIO;
}
