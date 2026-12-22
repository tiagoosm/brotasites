import { wordWidthUnits } from "@brotasites/catalog";

/** The classes site.css defines (.fit-w4 to .fit-w32). */
const MIN = 4;
const MAX = 32;

/**
 * E60: the .fit-wN class of a title by its widest word, in mean characters of the heading font
 * rounded up (wordWidthUnits). A line may also break after a hyphen between letters, so each
 * side counts as a word.
 */
export function wordFitClass(text: string): `fit-w${number}` {
  const words = text.trim().split(/\s+|(?<=\p{L}-)(?=\p{L})/u);
  const widest = Math.ceil(Math.max(...words.map(wordWidthUnits)));
  return `fit-w${Math.min(MAX, Math.max(MIN, widest))}`;
}
