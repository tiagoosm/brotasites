import { contrastRatio } from "@brotasites/schema";

// E57 PR 1: the client's chosen colors as the choice screen shows them ("Suas cores"). The same
// thresholds as `brandColorUsage` in the catalog (kept apart: the catalog does not load in the
// browser bundle): under 3:1 on the page, the 1st color is a band, the others are details.

export interface YourColor {
  hex: string;
  /** Set when the color cannot be used on the page as text or a button. */
  note?: string;
}

const BAND = "Aparece em faixas e botões, com o texto por cima.";
const DETAIL = "Aparece só em detalhes, para o texto continuar fácil de ler.";

/** True when the palette holds the chosen colors: the 1st as primary, the 2nd (if any) as accent. */
export function holdsBrandColors(
  brandColors: readonly string[],
  palette: { primary?: string; accent?: string },
): boolean {
  const [first, second] = [...new Set(brandColors.map((hex) => hex.toUpperCase()))];
  if (!first || palette.primary?.toUpperCase() !== first) return false;
  return second === undefined || palette.accent?.toUpperCase() === second;
}

export function yourColors(
  brandColors: readonly string[],
  palette: { background: string },
): YourColor[] {
  const unique = [...new Set(brandColors.map((hex) => hex.toUpperCase()))].slice(0, 3);
  return unique.map((hex, index) =>
    contrastRatio(hex, palette.background) >= 3
      ? { hex }
      : { hex, note: index === 0 ? BAND : DETAIL },
  );
}
