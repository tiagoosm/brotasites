import { variants } from "@brotasites/catalog";
import type { Block, Composition } from "@brotasites/schema/blocks";
import {
  type LayoutSection,
  layoutArrangements,
  type Section,
  type SectionLayout,
} from "@brotasites/schema/v1.2";

// Recipes (E56 PR 4, docs/blocks.md): a variant written as a block tree. The base variant of each
// of these 8 sections is a recipe the page draws through the block renderer; they are also the
// safety composition the review cascade falls back to (E56 PR 3). The hero and contact base
// variants, and every other variant, are still Astro components ("component") until PR 6.

export type RecipeKind = "blocks" | "component";

/** Variant id -> the section its block recipe draws. */
const blockVariants = {
  "sobre-split": "sobre",
  "servicos-cards": "servicos",
  "como-funciona-steps": "como-funciona",
  "diferenciais-grid": "diferenciais",
  "galeria-mosaic": "galeria",
  "depoimentos-cards": "depoimentos",
  "faq-accordion": "faq",
  "cta-final-band": "cta-final",
} as const satisfies Record<string, Section["id"]>;

export const blockRecipes: Record<string, RecipeKind> = Object.fromEntries(
  variants.map((variant) => [
    variant.id,
    variant.id in blockVariants ? ("blocks" as const) : ("component" as const),
  ]),
);

export const isBlockRecipe = (variantId: string) => blockRecipes[variantId] === "blocks";

/** What the section frame (heading, label, tone, divider) needs around the blocks. */
export interface RecipeFrame {
  title: string;
  label?: string;
  /** Draw the identity's pattern behind the section. */
  pattern?: boolean;
  /** Use the wide container. */
  wide?: boolean;
  /** Show the identity's ornament beside the blocks. */
  ornament?: boolean;
  /** Extra class on the section, for recipe-level layout. */
  layout?: "cta-band";
}

export interface Recipe {
  frame: RecipeFrame;
  /** May hold no block (an empty about): the page then shows the heading alone. */
  composition: Composition;
}

export interface RecipeContext {
  hasAsset: (assetId: string) => boolean;
  /** E57 PR 5: services offer "Pedir" per item (`ordersItems`; WhatsApp is checked by the link). */
  order?: boolean;
  /** E63: the business has WhatsApp, where each door leads. */
  whatsapp?: boolean;
}

/** Up to 3 columns, 2 for an even 4, never more than the items. */
const columnsFor = (count: number) => (count === 4 ? 2 : Math.max(1, Math.min(3, count)));

type ItemImage = { assetId: string; alt: string };

/**
 * E59: the photo of each card, and `framed` once one of them has a photo that can be shown, so
 * the cards without one keep the same shape.
 */
export function cardPhotos(items: readonly { image?: ItemImage }[], ctx: RecipeContext) {
  const images = items.map(({ image }) =>
    image && ctx.hasAsset(image.assetId)
      ? { image: { assetId: image.assetId, alt: image.alt } }
      : {},
  );
  const framed = images.some((item) => "image" in item);
  return { images, frame: framed ? { framed: true as const } : {} };
}

function serviceCards(
  items: Extract<Section, { id: "servicos" }>["content"]["items"],
  shape: { columns: number; look: "card" | "plain" },
  ctx: RecipeContext,
): Block {
  const { images, frame } = cardPhotos(items, ctx);
  return {
    type: "cartoes",
    ...shape,
    ...frame,
    items: items.map((item, index) => ({
      title: item.name,
      text: item.description || undefined,
      price: item.price || undefined,
      icon: item.icon,
      ...images[index],
      ...(ctx.order ? { order: true } : {}),
    })),
  };
}

/** The list cut into parts a block can hold. */
export function chunks<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/**
 * E64: a trade that sells only services lists up to 60 of them, more than one block holds
 * (`blocks.ts` in the schema). A longer list goes on in the next block of the same kind.
 */
function inBlocks(block: Block): Block[] {
  switch (block.type) {
    case "cartoes":
      return chunks(block.items, 12).map((items) => ({ ...block, items }));
    case "tabela-precos":
      // Only the first block keeps the featured rows.
      return chunks(block.items, 24).map((items, at) =>
        at === 0 ? { ...block, items } : { type: "tabela-precos", items },
      );
    case "lista":
      return chunks(block.items, 12).map((items) => ({ ...block, items }));
    default:
      return [block];
  }
}

/** The block tree of a section, or null when the section has no block recipe or nothing to show. */
export function recipeFor(section: Section, ctx: RecipeContext): Recipe | null {
  const tree = (id: string, frame: RecipeFrame, blocks: Block[]): Recipe => ({
    frame,
    composition: { id, blocks },
  });
  switch (section.id) {
    case "sobre": {
      const { title, text, image } = section.content;
      const photo = image && ctx.hasAsset(image.assetId) ? image : null;
      const words: Block[] = text ? [{ type: "texto", text, emphasis: "lead" }] : [];
      if (!photo) return tree("sobre", { title, label: "Nossa história", ornament: true }, words);
      const picture: Block = {
        type: "imagem",
        assetId: photo.assetId,
        alt: photo.alt,
        ratio: "free",
      };
      return tree("sobre", { title, label: "Nossa história" }, [
        words.length
          ? { type: "grade", columns: 2, gap: "l", align: "center", children: [...words, picture] }
          : picture,
      ]);
    }
    case "servicos": {
      const { title, items } = section.content;
      if (items.length === 0) return tree("servicos", { title, label: "O que fazemos" }, []);
      return tree("servicos", { title, label: "O que fazemos", pattern: true }, [
        ...inBlocks(serviceCards(items, { columns: columnsFor(items.length), look: "card" }, ctx)),
      ]);
    }
    case "como-funciona": {
      const { title, steps } = section.content;
      return tree(
        "como-funciona",
        { title, label: "Passo a passo" },
        steps.length
          ? [
              {
                type: "linha-do-tempo",
                items: steps.map((step) => ({ title: step.title, text: step.text || undefined })),
              },
            ]
          : [],
      );
    }
    case "diferenciais": {
      const { title, items } = section.content;
      return tree(
        "diferenciais",
        { title, label: "Por que a gente" },
        items.length
          ? [
              {
                type: "cartoes",
                columns: columnsFor(items.length),
                look: "plain",
                items: items.map((item) => ({
                  title: item.title,
                  text: item.text || undefined,
                  icon: item.icon,
                })),
              },
            ]
          : [],
      );
    }
    case "galeria": {
      const { title, images } = section.content;
      const photos = images
        .filter((image) => ctx.hasAsset(image.assetId))
        .map((image) => ({ assetId: image.assetId, alt: image.alt }));
      if (photos.length === 0) return null;
      return tree("galeria", { title, label: "Fotos", wide: true }, [
        { type: "galeria", images: photos, layout: "mosaic" },
      ]);
    }
    case "depoimentos": {
      const { title, items } = section.content;
      return tree(
        "depoimentos",
        { title, label: "Quem já veio" },
        items.length
          ? [
              {
                type: "grade",
                columns: columnsFor(items.length),
                gap: "m",
                align: "start",
                children: items.map((item) => ({
                  type: "citacao",
                  text: item.text,
                  author: item.name,
                  context: item.context || undefined,
                })),
              },
            ]
          : [],
      );
    }
    case "faq": {
      const { title, items } = section.content;
      return tree(
        "faq",
        { title, label: "Dúvidas" },
        items.length ? [{ type: "faq", items: items.map((item) => ({ ...item })) }] : [],
      );
    }
    case "cta-final": {
      const { title, subtitle, cta } = section.content;
      return tree("cta-final", { title, ornament: true, layout: "cta-band" }, [
        {
          type: "chamada",
          text: subtitle || undefined,
          label: cta.label,
          action: cta.action,
          section: cta.section,
        },
      ]);
    }
    default:
      return null;
  }
}

/**
 * E56 PR 6b: a section drawn in the arrangement the art director chose (`identity.layouts`).
 * It only rearranges the recipe's own blocks, which copy the section's content: no text is ever
 * added, so facts still come from the form. An arrangement the section does not have, or a
 * section without a recipe, gives the section's own recipe.
 */
export function layoutRecipe(
  section: Section,
  layout: SectionLayout,
  ctx: RecipeContext,
): Recipe | null {
  const base = recipeFor(section, ctx);
  if (!base) return base;
  const allowed = layoutArrangements[section.id as LayoutSection] as readonly string[] | undefined;
  if (!allowed?.includes(layout.arrangement)) return base;
  const columns = (count: number) => Math.max(1, Math.min(layout.columns, count));
  const swap = (blocks: Block[]): Recipe => ({
    ...base,
    composition: { ...base.composition, blocks },
  });
  switch (section.id) {
    case "sobre": {
      const [first] = base.composition.blocks;
      if (first?.type !== "grade") return base;
      if (layout.arrangement === "split-invertido") {
        return swap([{ ...first, children: [...first.children].reverse() }]);
      }
      if (layout.arrangement === "empilhado") return swap(first.children);
      return base;
    }
    case "servicos": {
      const { items } = section.content;
      if (items.length === 0) return base;
      // A table or a list of names has no room for the photos the client sent.
      const photos = "framed" in cardPhotos(items, ctx).frame;
      const rows = items.map((item) => ({
        name: item.name,
        price: item.price || undefined,
        description: item.description || undefined,
        ...(ctx.order ? { order: true } : {}),
      }));
      if (layout.arrangement === "tabela" && !photos) {
        return swap(inBlocks({ type: "tabela-precos", items: rows }));
      }
      // E63: the order is the client's; no label says "favorite" or "best seller".
      if (layout.arrangement.startsWith("quadro-") && !photos && items.length >= 3) {
        return swap(
          inBlocks({
            type: "tabela-precos",
            board: layout.arrangement === "quadro-lado" ? "side" : "top",
            lead: layout.arrangement === "quadro-dupla" ? 2 : 1,
            columns: Math.min(2, layout.columns),
            items: rows,
          }),
        );
      }
      const doors = ["portas", "porta-grande", "portas-faixas"].includes(layout.arrangement);
      if (doors && ctx.whatsapp && !photos && items.length >= 2 && items.length <= 6) {
        const cards = serviceCards(
          items,
          { columns: Math.max(2, columns(items.length)), look: "card" },
          ctx,
        );
        return swap([
          {
            ...(cards as Extract<Block, { type: "cartoes" }>),
            ...(layout.arrangement === "portas-faixas" ? { columns: 1 } : {}),
            ...(layout.arrangement === "porta-grande" ? { lead: true as const } : {}),
            door: layout.look === "plain" ? "outline" : "solid",
          },
        ]);
      }
      if (layout.arrangement === "lista" && !photos) {
        return swap(
          inBlocks({ type: "lista", marker: "check", items: items.map((item) => item.name) }),
        );
      }
      return swap(
        inBlocks(serviceCards(items, { columns: columns(items.length), look: layout.look }, ctx)),
      );
    }
    case "como-funciona": {
      const { steps } = section.content;
      if (steps.length === 0) return base;
      if (layout.arrangement === "lista") {
        return swap([{ type: "lista", marker: "number", items: steps.map((step) => step.title) }]);
      }
      if (layout.arrangement === "cartoes") {
        return swap([
          {
            type: "cartoes",
            columns: columns(steps.length),
            look: layout.look,
            items: steps.map((step) => ({ title: step.title, text: step.text || undefined })),
          },
        ]);
      }
      return base;
    }
    case "diferenciais": {
      const { items } = section.content;
      if (items.length === 0) return base;
      if (layout.arrangement === "lista") {
        return swap([{ type: "lista", marker: "check", items: items.map((item) => item.title) }]);
      }
      return swap([
        {
          type: "cartoes",
          columns: columns(items.length),
          look: layout.look,
          items: items.map((item) => ({
            title: item.title,
            text: item.text || undefined,
            icon: item.icon,
          })),
        },
      ]);
    }
    case "galeria": {
      const [gallery] = base.composition.blocks;
      if (gallery?.type !== "galeria") return base;
      return swap([{ ...gallery, layout: layout.arrangement === "grade" ? "grid" : "mosaic" }]);
    }
    case "depoimentos": {
      const [grid] = base.composition.blocks;
      if (grid?.type !== "grade") return base;
      return swap([{ ...grid, columns: columns(grid.children.length) as 1 | 2 | 3 | 4 }]);
    }
    default:
      return base;
  }
}
