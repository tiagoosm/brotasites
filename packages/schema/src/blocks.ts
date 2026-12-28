import { z } from "zod";
import { PRICE_TEXT_MAX } from "./v1.2/price.js";
import { assetIdSchema } from "./v1.2/primitives.js";
import { iconSchema } from "./v1.2/sections.js";
import { sectionIds } from "./v1.2/taxonomy.js";

// The block system (E56 PR 4, docs/blocks.md): a section or a page is a tree of primitive blocks
// whose parameters stay inside closed ranges. Every object is strict and every parameter is an
// enum or a bounded number, so no URL, CSS, class name, HTML or script can travel in a block: the
// renderer (packages/templates/src/blocks) maps each value to a fixed class and builds links only
// from the business contact.

export const MAX_BLOCKS = 60;
/** Containers nest at most this deep: a block inside a grid inside a band is depth 3. */
export const MAX_DEPTH = 3;

export const blockTypes = [
  "texto",
  "titulo",
  "imagem",
  "grade",
  "lista",
  "citacao",
  "faixa",
  "cartoes",
  "linha-do-tempo",
  "tabela-precos",
  "faq",
  "horarios",
  "galeria",
  "chamada",
] as const;
export type BlockType = (typeof blockTypes)[number];

const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) => z.string().trim().max(max).optional();

export const blockToneSchema = z.enum(["base", "surface", "inverse", "brand"]);
export const blockActionSchema = z.enum(["whatsapp", "phone", "email", "directions", "section"]);
const blockImageSchema = z.strictObject({
  assetId: assetIdSchema,
  alt: z.string().trim().max(160),
});

const textBlock = z.strictObject({
  type: z.literal("texto"),
  text: text(800),
  emphasis: z.enum(["normal", "strong", "lead"]),
});
const titleBlock = z.strictObject({
  type: z.literal("titulo"),
  text: text(120),
  /** Maps to the type scale (--step-2 … --step-5). */
  size: z.int().min(2).max(5),
  label: optionalText(40),
});
const imageBlock = z.strictObject({
  type: z.literal("imagem"),
  ...blockImageSchema.shape,
  ratio: z.enum(["square", "landscape", "portrait", "free"]),
});
const listBlock = z.strictObject({
  type: z.literal("lista"),
  items: z.array(text(120)).min(1).max(12),
  marker: z.enum(["check", "dot", "number"]),
});
const quoteBlock = z.strictObject({
  type: z.literal("citacao"),
  text: text(300),
  author: text(60),
  context: optionalText(60),
});
const cardsBlock = z.strictObject({
  type: z.literal("cartoes"),
  columns: z.int().min(1).max(4),
  /** "card": a raised surface; "plain": an icon badge over open space. */
  look: z.enum(["card", "plain"]),
  /** E59: every card opens with a frame of the same shape, its photo or its icon in it. */
  framed: z.literal(true).optional(),
  /** E63: large blocks in the button's color or outlined, each one a link to WhatsApp. */
  door: z.enum(["solid", "outline"]).optional(),
  /** E63: the first door takes the whole row, in larger type. */
  lead: z.literal(true).optional(),
  items: z
    .array(
      z.strictObject({
        title: text(60),
        text: optionalText(200),
        /** Copied from the form only, like every price. */
        price: optionalText(PRICE_TEXT_MAX),
        icon: iconSchema.optional(),
        image: blockImageSchema.optional(),
        /** A "Pedir este item" button; the renderer builds the WhatsApp link (E56 PR 5). */
        order: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(12),
});
const timelineBlock = z.strictObject({
  type: z.literal("linha-do-tempo"),
  items: z
    .array(z.strictObject({ title: text(60), text: optionalText(200) }))
    .min(1)
    .max(8),
});
const pricesBlock = z.strictObject({
  type: z.literal("tabela-precos"),
  /** E63: the first `lead` rows in very large type, beside or above the others. */
  board: z.enum(["side", "top"]).optional(),
  lead: z.int().min(1).max(2).optional(),
  columns: z.int().min(1).max(2).optional(),
  items: z
    .array(
      z.strictObject({
        name: text(60),
        /** Copied from the form only (CLAUDE.md, AI rules); the gates check the page. */
        price: optionalText(PRICE_TEXT_MAX),
        description: optionalText(200),
        order: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(24),
});
const faqBlock = z.strictObject({
  type: z.literal("faq"),
  items: z
    .array(z.strictObject({ question: text(120), answer: text(400) }))
    .min(1)
    .max(12),
});
const hoursBlock = z.strictObject({
  type: z.literal("horarios"),
  /** One summary line instead of the week table. */
  compact: z.boolean(),
});
const galleryBlock = z.strictObject({
  type: z.literal("galeria"),
  images: z.array(blockImageSchema).min(1).max(12),
  layout: z.enum(["grid", "mosaic"]),
});
const callBlock = z
  .strictObject({
    type: z.literal("chamada"),
    /** Optional: inside a section the heading already names the call. */
    title: optionalText(80),
    text: optionalText(200),
    label: text(30),
    action: blockActionSchema,
    section: z.enum(sectionIds).optional(),
  })
  .refine((block) => block.action !== "section" || block.section !== undefined, {
    message: "A chamada para uma seção precisa dizer qual seção.",
    path: ["section"],
  });

export type LeafBlock =
  | z.infer<typeof textBlock>
  | z.infer<typeof titleBlock>
  | z.infer<typeof imageBlock>
  | z.infer<typeof listBlock>
  | z.infer<typeof quoteBlock>
  | z.infer<typeof cardsBlock>
  | z.infer<typeof timelineBlock>
  | z.infer<typeof pricesBlock>
  | z.infer<typeof faqBlock>
  | z.infer<typeof hoursBlock>
  | z.infer<typeof galleryBlock>
  | z.infer<typeof callBlock>;
export interface GridBlock {
  type: "grade";
  columns: number;
  gap: "s" | "m" | "l";
  align: "start" | "center";
  children: Block[];
}
export interface BandBlock {
  type: "faixa";
  tone: z.infer<typeof blockToneSchema>;
  children: Block[];
}
export type Block = LeafBlock | GridBlock | BandBlock;

// The tree is built by levels, without recursion: a block at the third level can only be a leaf,
// so depth and "no band inside a band" are part of the schema itself, and a hostile tree nested
// a thousand levels deep fails like any invalid input instead of exhausting the stack.
const leafBlock = z.union([
  textBlock,
  titleBlock,
  imageBlock,
  listBlock,
  quoteBlock,
  cardsBlock,
  timelineBlock,
  pricesBlock,
  faqBlock,
  hoursBlock,
  galleryBlock,
  callBlock,
]);
const grid = <T extends z.ZodType>(child: T) =>
  z.strictObject({
    type: z.literal("grade"),
    columns: z.int().min(1).max(4),
    gap: z.enum(["s", "m", "l"]),
    align: z.enum(["start", "center"]),
    children: z.array(child).min(1).max(MAX_BLOCKS),
  });
const band = <T extends z.ZodType>(child: T) =>
  z.strictObject({
    type: z.literal("faixa"),
    tone: blockToneSchema,
    children: z.array(child).min(1).max(MAX_BLOCKS),
  });
/** Second level, outside a band: a leaf, a grid of leaves or a band of leaves. */
const secondLevel = z.union([leafBlock, grid(leafBlock), band(leafBlock)]);
/** Second level inside a band: no other band. */
const secondLevelInBand = z.union([leafBlock, grid(leafBlock)]);

export const blockSchema = z.union([
  leafBlock,
  grid(secondLevel),
  band(secondLevelInBand),
]) as unknown as z.ZodType<Block>;

const childrenOf = (block: Block): Block[] =>
  block.type === "grade" || block.type === "faixa" ? block.children : [];

/** Problems with the shape of a tree that one block alone cannot see. */
export function treeProblems(blocks: Block[]): string[] {
  const problems: string[] = [];
  let count = 0;
  const walk = (list: Block[], depth: number, inBand: boolean) => {
    for (const block of list) {
      count++;
      if (depth > MAX_DEPTH) problems.push(`Blocos aninhados além de ${MAX_DEPTH} níveis.`);
      if (block.type === "faixa" && inBand) problems.push("Uma faixa não pode conter outra faixa.");
      walk(childrenOf(block), depth + 1, inBand || block.type === "faixa");
    }
  };
  walk(blocks, 1, false);
  if (count > MAX_BLOCKS) problems.push(`Mais de ${MAX_BLOCKS} blocos.`);
  return [...new Set(problems)];
}

export const compositionSchema = z
  .strictObject({
    /** The section (or, from schema 1.3, the page) this tree draws. */
    id: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/),
    blocks: z.array(blockSchema).min(1).max(MAX_BLOCKS),
  })
  .superRefine((composition, ctx) => {
    for (const message of treeProblems(composition.blocks)) {
      ctx.addIssue({ code: "custom", message, path: ["blocks"] });
    }
  });
export type Composition = z.infer<typeof compositionSchema>;
