// E57 PR 5: whether a config carries the rich sections marker (`design.sections: "rich"`, schema
// 1.3). Variants receive the config typed as 1.2, so the field is read loosely here.
export function isRich(config: { design: object }): boolean {
  return (config.design as { sections?: string }).sections === "rich";
}

/** Families whose items are things to buy: only they get "Pedir" per item. */
const orderFamilies = new Set(["food", "retail"]);

/**
 * E57 PR 5: whether services offer "Pedir" per item (WhatsApp is checked by the link itself).
 * A consultation or a haircut is booked, not ordered, and some councils limit how services are
 * advertised; those keep only the section's own call.
 */
export function ordersItems(config: { business: { family: string }; design: object }): boolean {
  return isRich(config) && orderFamilies.has(config.business.family);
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
