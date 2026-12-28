import { z } from "zod";
import { categoryInfo } from "./taxonomy.js";

// E64: the price of one item (docs/form-flow.md, "Prices"). In cents, with its own fields; the
// free text of before (`price`) is never deleted nor turned into a number by guessing.

/** The most a price may be: R$ 999.999,99. */
export const MAX_CENTS = 99_999_999;
export const priceUnits = ["kg", "hora", "unidade"] as const;
export type PriceUnit = (typeof priceUnits)[number];
/** The longest price as shown: "A partir de R$ 999.999,99/unidade", or the old free text. */
export const PRICE_TEXT_MAX = 40;

export const costSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("valor"),
    // 0 while the client is still typing: asked, not answered (pricesMissing).
    cents: z.int().min(0).max(MAX_CENTS, "Confira o preço."),
    from: z.boolean().optional(),
    unit: z.enum(priceUnits).optional(),
  }),
  z.object({ kind: z.literal("consulta") }),
]);
export type Cost = z.infer<typeof costSchema>;

/** What an item says about its price. `cost: null` means asked and not answered yet. */
export interface Priced {
  price?: string;
  cost?: Cost | null;
}

export function formatCents(cents: number): string {
  const reais = Math.floor(cents / 100)
    .toString()
    .replace(/\B(?=(\d{3})+$)/g, ".");
  return `R$ ${reais},${(cents % 100).toString().padStart(2, "0")}`;
}

/** "A partir de R$ 12,90/kg", or "Sob consulta". The "R$" never ends a line alone. */
export function formatCost(cost: Cost): string {
  if (cost.kind === "consulta") return "Sob consulta";
  return `${cost.from ? "A partir de " : ""}${formatCents(cost.cents).replace(" ", "\u00a0")}${cost.unit ? `/${cost.unit}` : ""}`;
}

/** The cents in what the client typed: digits only, as a card machine reads them. */
export function priceDigits(typed: string): number {
  return Number(typed.replace(/\D/g, "").replace(/^0+/, "").slice(0, String(MAX_CENTS).length));
}

export const costAnswered = (cost: Cost | null | undefined): cost is Cost =>
  cost?.kind === "consulta" || (cost?.kind === "valor" && cost.cents > 0);

/** The price as the site shows it: the answer, else the old free text. */
export function priceText(item: Priced): string | undefined {
  return costAnswered(item.cost) ? formatCost(item.cost) : item.price?.trim() || undefined;
}

/** Health trades whose councils do not restrict prices the same way (page-matrix.ts, E59). */
const pricedHealth = new Set([
  "veterinario",
  "clinica-veterinaria-24h",
  "pilates-personal",
  "educador-fisico",
  "terapias-integrativas",
  "psicopedagogia",
]);
/** The bar association restricts prices. */
const law = new Set([
  "advogado",
  "advocacia-trabalhista",
  "advocacia-familia",
  "advocacia-previdenciaria",
]);

/** Whether the trade may show prices on its site: not in regulated health nor in law. */
export function allowsPrices(categoryId: string | undefined): boolean {
  if (!categoryId) return true;
  if (law.has(categoryId)) return false;
  return categoryInfo(categoryId)?.family !== "health" || pricedHealth.has(categoryId);
}
