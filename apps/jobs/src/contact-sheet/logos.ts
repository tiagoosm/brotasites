import { type LogoFactsLike, type LogoPalette, logoHeader, logoReads } from "@brotasites/catalog";

// E57 PR 6: the hard logo cases of E57 PR 2, drawn at run time from SVG (never a client image),
// for the logo sheet of the contact sheet: the same business once per case, so the only thing
// that changes between rows is the logo and what the smart logo decides about it.

export interface LogoCase {
  id: string;
  label: string;
  width: number;
  height: number;
  /** JPEG has no alpha: the white-background case as a phone or a printer leaves it. */
  format: "png" | "jpeg";
  /** The SVG body, drawn on a canvas of width × height. */
  body: string;
}

const letters = (width: number, height: number, fill: string, text = "ZÉ") =>
  `<text x="${width / 2}" y="${height * 0.66}" text-anchor="middle" font-family="DejaVu Serif, serif" font-weight="700" font-size="${Math.round(height * 0.48)}" fill="${fill}">${text}</text>`;

export const LOGO_CASES: readonly LogoCase[] = [
  {
    id: "solid-black",
    label: "Fundo preto",
    width: 600,
    height: 240,
    format: "png",
    body: `<rect width="600" height="240" fill="#000"/>${letters(600, 240, "#fff")}`,
  },
  {
    id: "solid-white",
    label: "Fundo branco (JPEG)",
    width: 600,
    height: 240,
    format: "jpeg",
    body: `<rect width="600" height="240" fill="#fff"/>${letters(600, 240, "#1a1a1a")}`,
  },
  {
    id: "transparent-dark",
    label: "Transparente, logo escura",
    width: 500,
    height: 240,
    format: "png",
    body: letters(500, 240, "#1a1a1a"),
  },
  {
    id: "transparent-light",
    label: "Transparente, logo clara",
    width: 500,
    height: 240,
    format: "png",
    body: letters(500, 240, "#f2f2f2"),
  },
  {
    id: "gradient",
    label: "Fundo em degradê",
    width: 500,
    height: 300,
    format: "png",
    body: `<defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="#7c2d12"/><stop offset="1" stop-color="#facc15"/></linearGradient></defs><rect width="500" height="300" fill="url(#g)"/>${letters(500, 300, "#fff")}`,
  },
  {
    id: "photo",
    label: "Logo sobre foto",
    width: 400,
    height: 400,
    format: "jpeg",
    body: `<rect width="400" height="400" fill="#6b8f71"/><circle cx="120" cy="140" r="90" fill="#c9a66b"/><circle cx="300" cy="260" r="120" fill="#3e5641"/><rect y="300" width="400" height="100" fill="#8d6e63"/>${letters(400, 400, "#fff")}`,
  },
  {
    id: "wide",
    label: "Muito larga",
    width: 1200,
    height: 120,
    format: "png",
    body: letters(1200, 120, "#1a1a1a", "PADARIA DO ZÉ · DESDE A MADRUGADA"),
  },
  {
    id: "tiny",
    label: "Muito pequena",
    width: 64,
    height: 64,
    format: "png",
    body: `<circle cx="32" cy="32" r="30" fill="#b45309"/>${letters(64, 64, "#fff", "Z")}`,
  },
];

export function logoSvg(item: LogoCase): Buffer {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${item.width}" height="${item.height}" viewBox="0 0 ${item.width} ${item.height}">${item.body}</svg>`,
  );
}

/** One direction's line in logos.json: what the header rendered and the reviewer's read check. */
export interface LogoRow {
  header: string | null;
  text: string | null;
  plate: string | null;
  source: string | null;
  /** logoReads, the part of "Logo com contraste ruim" a decision can fail (plate, 3:1). */
  check: "passa" | "falha" | null;
  /** Why there is no decision, when there is none. */
  reason: string | null;
}

export function logoRow(
  facts: LogoFactsLike,
  identity: { markStyle: string; palette: unknown },
  features: { smartLogo?: boolean },
): LogoRow {
  const none = (reason: string): LogoRow => ({
    header: null,
    text: null,
    plate: null,
    source: null,
    check: null,
    reason,
  });
  // The same condition as the pipeline's withSmartLogo (apps/jobs/src/logo-brand.ts).
  if (identity.markStyle !== "logo") return none("sem logo no cabeçalho");
  if (features.smartLogo !== true) return none("sem logo inteligente nesta direção");
  const decided = logoHeader(facts, identity.palette as LogoPalette);
  return {
    header: decided.background,
    text: decided.text,
    plate: decided.plate?.color ?? null,
    source: decided.source,
    check: logoReads(decided, facts) ? "passa" : "falha",
    reason: null,
  };
}
