import {
  type Climate,
  climatesFor,
  createRandom,
  fontPairs,
  fonts,
  generatePalette,
  hexToOklch,
  type PaletteMode,
  type Personality,
  paletteDistance,
} from "@brotasites/catalog";
import type { Family, Identity } from "@brotasites/schema/v1.2";
import { type EngineInput, preferredPaletteMode } from "./input.js";
import { modeFromReasons } from "./redo.js";

// E62 PR 2: the 3 palettes of a round when the client chose no color. Colors the client chose
// follow E59 (`brandOptions`) and never pass here.

/** Least distance between two palettes of a round without chosen colors (`paletteDistance`). */
export const MIN_ROUND_PALETTE_DISTANCE = 0.08;

/** Least gap (degrees) between the button colors of two directions, grays aside. */
export const MIN_ROUND_HUE_GAP = 30;

type Look = Pick<Identity, "palette" | "fontPair">;

/** The hues (degrees) a visitor expects from the trade; empty where none stands out. */
const typicalHues: Record<Family, readonly [number, number][]> = {
  food: [[20, 60]],
  beauty: [[340, 380]],
  health: [[155, 260]],
  automotive: [[15, 40]],
  "home-services": [[235, 270]],
  retail: [],
  education: [[235, 275]],
  professionals: [[235, 280]],
  "events-creative": [[320, 370]],
  "pet-agro-institutions": [[125, 165]],
};

/** The primary is a color of the trade's own (a gray one says nothing). */
export function isTypical(palette: Look["palette"], family: Family): boolean {
  const { c, h } = hexToOklch(palette.primary);
  if (c < 0.05) return false;
  return typicalHues[family].some(([from, to]) => (h >= from && h <= to) || h + 360 <= to);
}

/** Button hues (degrees) that read as another trade; empty where no color is out of place. */
const oddHues: Partial<Record<Family, readonly [number, number]>> = {
  automotive: [285, 370],
  "home-services": [285, 370],
};

/** E63: the primary does not read as another trade's. A suggestion for the draw, never a refusal. */
export function suitsTrade(palette: Look["palette"], family: Family): boolean {
  const odd = oddHues[family];
  const { c, h } = hexToOklch(palette.primary);
  if (!odd || c < 0.05) return true;
  return !((h >= odd[0] && h <= odd[1]) || h + 360 <= odd[1]);
}

/** A cream page under a serif title. */
export function isCreamSerif({ palette, fontPair }: Look): boolean {
  const { l, c, h } = hexToOklch(palette.background);
  if (l < 0.9 || c < 0.005 || h < 50 || h > 115) return false;
  const heading = fontPairs.find((pair) => pair.id === fontPair)?.heading;
  return fonts.find((font) => font.id === heading)?.category === "serif";
}

/** A page close to black with one bright color. */
export function isBlackAndBright({ palette }: Look): boolean {
  return hexToOklch(palette.background).l < 0.22 && hexToOklch(palette.primary).c >= 0.07;
}

function sameHue(a: Look, b: Look): boolean {
  const [x, y] = [hexToOklch(a.palette.primary), hexToOklch(b.palette.primary)];
  if (Math.min(x.c, y.c) < 0.05) return false;
  const gap = Math.abs(x.h - y.h);
  return Math.min(gap, 360 - gap) < MIN_ROUND_HUE_GAP;
}

/** What a direction's colors repeat from the others of the round, for the team and the AI. */
export function roundColorIssues(look: Look, others: readonly Look[], family: Family): string[] {
  const issues: string[] = [];
  if (isCreamSerif(look) && others.some(isCreamSerif)) {
    issues.push("a second cream page with a serif title");
  }
  if (isBlackAndBright(look) && others.some(isBlackAndBright)) {
    issues.push("a second near-black page with one bright color");
  }
  if (isTypical(look.palette, family) && others.some((o) => isTypical(o.palette, family))) {
    issues.push("a second palette in the usual color of the trade");
  }
  if (others.some((o) => paletteDistance(look.palette, o.palette) < MIN_ROUND_PALETTE_DISTANCE)) {
    issues.push("a palette too close to another one");
  }
  if (others.some((other) => sameHue(look, other))) issues.push("the button color of another one");
  return issues;
}

/** The logo's leading color stays as it is on this climate's page (AA may ask to move it). */
function keepsLogoColor(climate: Climate, personality: Personality, color: string): boolean {
  const palette = generatePalette({
    personality,
    climate,
    mode: climate.mode,
    random: createRandom("logo"),
    brandColors: [color],
    keepBrandColor: true,
  });
  return palette.primary === color.toUpperCase();
}

/**
 * The climates a direction may use. The client's "Mais claro" or "Mais escuro" sets the mode of
 * all 3. The photos set it for the first two, and leave `contraste` free; without photos to read,
 * `contraste` inverts the first one. "Do seu jeito" with a logo takes a page where the logo's
 * color stays exact, when the asked mode has one.
 */
export function usableClimates(
  input: Pick<EngineInput, "photoEvidence" | "feedback" | "extractedBrandColors">,
  id: string,
  personality: Personality,
  firstMode: PaletteMode,
): readonly Climate[] {
  const asked = modeFromReasons(input.feedback?.reasons ?? []);
  const photos = preferredPaletteMode(input);
  const opposite: PaletteMode = firstMode === "light" ? "dark" : "light";
  const own = id === "contraste" ? (photos ? undefined : opposite) : photos;
  const usable = climatesFor(personality, asked ?? own);
  const logo = input.extractedBrandColors?.[0];
  if (id !== "fiel-a-marca" || !logo) return usable;
  const exact = usable.filter((climate) => keepsLogoColor(climate, personality, logo));
  return exact.length > 0 ? exact : usable;
}
