import type { SiteConfig } from "@brotasites/schema/v1.2";
import { shortText } from "../../v13/lib.js";

// E63 (docs/schema-1.3.md, "Fine finish"): the pieces of `design.finish: "fine"` that CSS alone
// cannot do. Variants receive the config typed as 1.2, so the field is read loosely here.
export function isFine(config: { design: object }): boolean {
  return (config.design as { finish?: string }).finish === "fine";
}

/** Up to this many characters a label fits beside the name and the menu on a phone. */
const SHORT_LABEL = 10;

/** The header button's words on a phone: one word for the same contact, or the label itself. */
export function phoneLabel(config: Pick<SiteConfig, "business" | "navigation">): string {
  const { ctaLabel } = config.navigation;
  if (ctaLabel.length <= SHORT_LABEL) return ctaLabel;
  const { whatsapp, phone, email } = config.business.contact;
  if (whatsapp) return "WhatsApp";
  if (phone) return "Ligar";
  return email ? "E-mail" : "Contato";
}

/** A photo's width in a grid of 6 columns. */
export type TileSpan = 2 | 3 | 4 | 6;

/**
 * The width of each photo so that every row is full, whatever the count. "grid" uses rows of 3
 * (and of 2 while the count asks for them), "mosaic" pairs of a wide and a narrow photo.
 */
export function galleryTiles(count: number, layout: "grid" | "mosaic"): TileSpan[] {
  if (count <= 1) return count === 1 ? [6] : [];
  if (count === 2) return [3, 3];
  if (layout === "grid") {
    const wide = count % 3 === 0 ? 0 : count % 3 === 1 ? 4 : 2;
    return Array.from({ length: count }, (_, index) => (index < wide ? 3 : 2));
  }
  const pairs = count % 2 === 0 ? count : count - 3;
  return Array.from({ length: count }, (_, index) => {
    if (index >= pairs) return 2;
    return index % 4 === 0 || index % 4 === 3 ? 4 : 2;
  });
}

/** What the tag says when the variant's own one repeats the title. */
const otherLabels: Record<string, string> = {
  servicos: "O que fazemos",
  galeria: "Veja de perto",
  sobre: "Nossa história",
  contato: "Fale com a gente",
};
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The section's tag: never the title again, and "Cardápio" only where food is sold. */
export function sectionLabel(
  id: string,
  title: string,
  label: string | undefined,
  family: string,
): string | undefined {
  if (!label) return undefined;
  const wrong = same(label, title) || (same(label, "Cardápio") && family !== "food");
  if (!wrong) return label;
  const other = otherLabels[id];
  return other && !same(other, title) ? other : undefined;
}

const TEASER_NAMES = 4;
const TEASER_CHARS = 160;

/**
 * What the short section that links to a page says of it: the first names of its items, the
 * first questions, or the start of its text; nothing for photos and testimonials, whose names
 * are the customers'.
 */
export function teaserIntro(id: string, content: object): string | null {
  if (id === "depoimentos") return null;
  const { items, text } = content as { items?: unknown; text?: unknown };
  if (Array.isArray(items)) {
    const pick = (key: "name" | "question") =>
      items
        .map((item: Record<string, unknown> | null) => item?.[key])
        .filter((value): value is string => typeof value === "string" && value.trim() !== "");
    const names = pick("name");
    if (names.length === 0) return pick("question").slice(0, 2).join(" ") || null;
    const more = names.length - TEASER_NAMES;
    return `${names.slice(0, TEASER_NAMES).join(", ")}${more > 0 ? ` e mais ${more}` : ""}`;
  }
  return typeof text === "string" ? shortText(text, TEASER_CHARS) || null : null;
}
