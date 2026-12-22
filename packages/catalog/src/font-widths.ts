// E57 PR 3: how wide each font sets, as the mean advance per character in em, measured in
// Chromium on a pt-BR sample ("Pão de fermentação natural Sobrancelhas Tatuagem Contabilidade
// Olhar Design Tinta Preta Clínica") at the heaviest weight any pair uses it as a heading
// (400 otherwise). The compact hero sizes its title from it, so a wide display font (Syne,
// Unbounded) neither cuts a word nor wraps into a tall block. Re-measure when a font is added.
const HEADING_WIDTH_EM: Readonly<Record<string, number>> = {
  fraunces: 0.523,
  "instrument-serif": 0.353,
  "dm-serif-display": 0.461,
  "cormorant-garamond": 0.413,
  "young-serif": 0.527,
  "bricolage-grotesque": 0.514,
  "space-grotesk": 0.501,
  manrope: 0.478,
  "dm-sans": 0.481,
  fredoka: 0.475,
  "baloo-2": 0.472,
  newsreader: 0.467,
  "eb-garamond": 0.414,
  bitter: 0.491,
  archivo: 0.519,
  "plus-jakarta-sans": 0.488,
  outfit: 0.482,
  sora: 0.536,
  syne: 0.84,
  unbounded: 0.66,
  nunito: 0.499,
  caveat: 0.355,
  kalam: 0.443,
};

/** Mean character width of a font in em (0.62 for an unknown one, the old fixed guess). */
export function headingWidthEm(id: string): number {
  return HEADING_WIDTH_EM[id] ?? 0.62;
}

// E60: how wide each character sets against its font's mean (headingWidthEm), as an upper bound
// over every heading font of the catalog at its pair's weight, measured in Chromium. The mean
// alone says little about one word: "Quem" in Syne is 1.48 times it. Checked against the real
// fonts in packages/reviewer/test/e2e/title-fit-build.test.ts: re-measure when a font is added.
const CHAR_WIDTHS: readonly (readonly [number, string])[] = [
  [0.72, "ijl.,:;!'‘’"],
  [0.84, "I"],
  [0.96, "ft()"],
  [1.05, 'r/"“”'],
  [1.24, "cesvxyzJ?-ºª°•|"],
  [1.33, "abdghknopqu"],
  [1.39, "0123456789$"],
  [1.5, "BEFLPS–+="],
  [1.58, "YZ"],
  [1.77, "ACGKRTVXw"],
  [1.87, "DOQU&#"],
  [2, "mHN%"],
  [2.3, "MW@—"],
];
const charWidth = new Map(
  CHAR_WIDTHS.flatMap(([width, chars]) => [...chars].map((char) => [char, width] as const)),
);
const WIDEST = 2.3;

/**
 * The widest a word can be, in mean characters of its font: times headingWidthEm it is the
 * word's width in em, never under the drawn one. Accents do not widen a letter; a character
 * outside the table counts as the widest.
 */
export function wordWidthUnits(word: string): number {
  return [...word.normalize("NFD").replace(/\p{M}/gu, "")].reduce(
    (sum, char) => sum + (charWidth.get(char) ?? WIDEST),
    0,
  );
}
