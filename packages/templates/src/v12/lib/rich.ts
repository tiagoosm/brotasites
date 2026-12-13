// E57 PR 5: whether a config carries the rich sections marker (`design.sections: "rich"`, schema
// 1.3). Variants receive the config typed as 1.2, so the field is read loosely here.
export function isRich(config: { design: object }): boolean {
  return (config.design as { sections?: string }).sections === "rich";
}

/** Ordinal numeral of a list item (01, 02, ...): layout, never a claim. */
export const ordinal = (index: number) => String(index + 1).padStart(2, "0");

const labels: Record<string, string> = {
  sobre: "Nossa história",
  servicos: "O que fazemos",
  "como-funciona": "Passo a passo",
  diferenciais: "Por que a gente",
  galeria: "Fotos",
  depoimentos: "Quem já veio",
  faq: "Dúvidas",
  "cta-final": "Vamos lá",
  contato: "Fale com a gente",
};

/** E57 PR 5: the short tag a rich section shows when its variant or recipe has none. */
export function richLabel(id: string, fallback: string): string {
  return labels[id] ?? fallback;
}
