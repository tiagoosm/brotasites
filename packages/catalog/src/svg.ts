import type { Motif, Piece } from "@brotasites/schema/v1.2";
import { type Ornament, ornamentSets } from "./ornaments.js";

// E56 PR 6b: motifs of the catalog's ornaments, the generated piece as an ornament, and the
// sanitizer every SVG we write goes through before a page holds it. The piece's parts were
// already checked by the schema's path grammar; this is the second lock, on the written markup.

/** The catalog ornaments' motifs. Motifs missing here are the ones the AI may draw. */
export const ornamentMotifs: Record<string, Motif> = {
  seal: "circulo",
  "star-burst": "estrela",
  sparkle: "estrela",
  flower: "flor",
  blob: "gota",
  squiggle: "onda",
  "zigzag-line": "onda",
  "arch-outline": "arco",
  "grid-thin": "grade",
  "circle-ring": "circulo",
  "half-circles": "arco",
};

/** True when the ornament set already draws this motif (no piece is generated then). */
export function setHasMotif(setId: string, motif: Motif): boolean {
  const set = ornamentSets.find((item) => item.id === setId);
  return Boolean(set?.ornaments.some((id) => ornamentMotifs[id] === motif));
}

export function pieceOrnament(piece: Piece): Ornament {
  return { id: `ai-${piece.fingerprint}`, viewBox: piece.viewBox, parts: piece.parts };
}

export const MAX_SVG_BYTES = 8 * 1024;

const allowed: Record<string, readonly string[]> = {
  svg: ["class", "viewBox", "aria-hidden", "focusable"],
  path: [
    "fill",
    "stroke",
    "stroke-width",
    "stroke-linecap",
    "stroke-linejoin",
    "stroke-dasharray",
    "d",
  ],
};

const valuePattern: Record<string, RegExp> = {
  class: /^[a-z0-9 -]+$/,
  viewBox: /^-?\d+(\.\d+)? -?\d+(\.\d+)? \d+(\.\d+)? \d+(\.\d+)?$/,
  "aria-hidden": /^true$/,
  focusable: /^false$/,
  fill: /^(currentColor|none)$/,
  stroke: /^currentColor$/,
  "stroke-width": /^\d+(\.\d+)?$/,
  "stroke-linecap": /^round$/,
  "stroke-linejoin": /^round$/,
  "stroke-dasharray": /^\d+(\.\d+)?( \d+(\.\d+)?){0,3}$/,
  d: /^[MLHVCSQTAZ0-9 ,.-]+$/,
};

/**
 * The SVG itself when it is one `<svg>` holding only `<path>` elements with the attributes our
 * writer uses; null otherwise. No script, foreignObject, url(), href, handler or entity can pass.
 */
export function sanitizeSvg(svg: string): string | null {
  if (new TextEncoder().encode(svg).length > MAX_SVG_BYTES) return null;
  if (/url\(|script|foreignobject|href|&|<!|<\?/i.test(svg)) return null;
  const tag = /<(\/?)([a-zA-Z]+)((?:\s+[a-zA-Z-]+="[^"<>]*")*)\s*(\/?)>/g;

  let depth = 0;
  let opened = false;
  let position = 0;
  for (const match of svg.matchAll(tag)) {
    if (match.index !== position) return null;
    position = match.index + match[0].length;
    const [, closing, name, attributes = "", selfClosing] = match;
    // Own keys only: "constructor" or "toString" must not pass as a tag.
    if (!Object.hasOwn(allowed, name as string)) return null;
    const names = allowed[name as string];
    if (!names) return null;
    if (name === "svg") {
      if (closing) {
        if (depth !== 1) return null;
        depth = 0;
        continue;
      }
      if (opened || selfClosing) return null;
      opened = true;
      depth = 1;
    } else {
      if (depth !== 1 || closing || !selfClosing) return null;
    }
    for (const attribute of attributes.matchAll(/([a-zA-Z-]+)="([^"]*)"/g)) {
      const [, key, value] = attribute;
      if (!names.includes(key as string)) return null;
      if (!valuePattern[key as string]?.test(value as string)) return null;
    }
  }
  const rest = svg.slice(position);
  return opened && depth === 0 && rest === "" ? svg : null;
}
