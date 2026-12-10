import { createHash } from "node:crypto";
import type { Variant } from "@brotasites/catalog";
import { allowedVariants } from "@brotasites/engine";
import type { AnySiteConfig, SectionId } from "@brotasites/schema/v1.3";
import { engineInputOf } from "./review.js";

// E56 PR 3, the cascade's other compositions (docs/ai-and-reviewer.md, "Review policy").
// The approved identity stays locked (palette, fonts, personality, ornaments): only the layout
// of each section changes, inside the catalog.

/** The E5 base variant of every section: shipped for every family and personality, tested. */
export const SAFETY_VARIANTS = {
  hero: "hero-split",
  sobre: "sobre-split",
  servicos: "servicos-cards",
  "como-funciona": "como-funciona-steps",
  diferenciais: "diferenciais-grid",
  galeria: "galeria-mosaic",
  depoimentos: "depoimentos-cards",
  faq: "faq-accordion",
  "cta-final": "cta-final-band",
  contato: "contato-columns",
} as const satisfies Record<SectionId, string>;

/** E56 PR 6b: the cascade's pages are the catalog's own: no layouts and no generated piece. */
function withoutAiFreedoms<T extends { layouts?: unknown; ornamentPiece?: unknown }>(
  identity: T,
): Omit<T, "layouts" | "ornamentPiece"> {
  const { layouts: _layouts, ornamentPiece: _piece, ...rest } = identity;
  return rest;
}

function pick(seed: string, section: string, options: readonly string[]): string | undefined {
  if (options.length === 0) return undefined;
  const hash = createHash("sha256").update(`${seed}|${section}`).digest();
  return options[hash.readUInt32BE(0) % options.length];
}

/**
 * Cascade step 2: every section gets another allowed variant, drawn by the new seed (the same
 * seed gives the same page). A section with no other option keeps its own.
 */
export function recompose(
  config: AnySiteConfig,
  seed: string,
  variants: readonly Variant[],
): AnySiteConfig {
  const identity = config.design.identity;
  if (!identity) return config;
  const input = engineInputOf(config);
  const other = (section: SectionId, current: string | undefined) => {
    const ids = allowedVariants(variants, section, input, identity.personality).map(
      (variant) => variant.id,
    );
    const fresh = ids.filter((id) => id !== current);
    return pick(seed, section, fresh) ?? current;
  };
  const sectionVariants: typeof identity.sectionVariants = {};
  for (const [section, current] of Object.entries(identity.sectionVariants)) {
    const id = other(section as SectionId, current);
    if (id) sectionVariants[section as SectionId] = id;
  }
  return {
    ...config,
    design: {
      ...config.design,
      identity: {
        ...withoutAiFreedoms(identity),
        heroVariant: other("hero", identity.heroVariant) ?? identity.heroVariant,
        sectionVariants,
      },
    },
  };
}

/**
 * Cascade step 3: the base variant of every section. The caller passes the client's own text
 * (the form, no AI copy), so nothing on the page was generated.
 */
export function safetyComposition(config: AnySiteConfig): AnySiteConfig {
  const identity = config.design.identity;
  if (!identity) return config;
  const sectionVariants: typeof identity.sectionVariants = {};
  for (const section of Object.keys(identity.sectionVariants) as SectionId[]) {
    sectionVariants[section] = SAFETY_VARIANTS[section];
  }
  return {
    ...config,
    design: {
      ...config.design,
      identity: {
        ...withoutAiFreedoms(identity),
        heroVariant: SAFETY_VARIANTS.hero,
        sectionVariants,
      },
    },
  };
}
