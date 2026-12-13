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
