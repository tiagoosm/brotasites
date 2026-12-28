import { z } from "zod";
import { PRICE_TEXT_MAX } from "../v1.2/price.js";
import { imageSchema } from "../v1.2/primitives.js";
import type { Family } from "../v1.2/taxonomy.js";

// The page kinds of schema 1.3 (docs/schema-1.3.md). Ids are the URL slug and stay in pt-BR.
// Kinds that 1.2 already holds as sections (sobre, servicos, galeria, depoimentos, faq,
// contato) take their content from `sections`; `pages` holds only what 1.2 has no place for,
// plus the about page's extras. Maximums always apply; minimums only on an enabled page.

export const pageIds = [
  "inicio",
  "sobre",
  "produtos",
  "servicos",
  "cardapio",
  "portfolio",
  "galeria",
  "equipe",
  "depoimentos",
  "faq",
  "contato",
  "precos",
  "cursos-turmas",
  "antes-depois",
  "areas-atendidas",
  "pacotes",
  "marcas",
  "promocoes",
] as const;
export type PageId = (typeof pageIds)[number];

/** Kinds whose content lives in `pages` (the others come from sections or the business). */
export const ownPageIds = [
  "sobre",
  "produtos",
  "cardapio",
  "precos",
  "pacotes",
  "promocoes",
  "portfolio",
  "equipe",
  "cursos-turmas",
  "antes-depois",
  "areas-atendidas",
  "marcas",
] as const satisfies readonly PageId[];
export type OwnPageId = (typeof ownPageIds)[number];

/** Before-and-after only shows real photos of a job, never in beauty or health (E56 PR 3). */
export const beforeAfterFamilies: readonly Family[] = [
  "home-services",
  "automotive",
  "events-creative",
];

const title = z.string().trim().min(1).max(60);
const intro = z.string().trim().max(300).optional();
const price = z.string().trim().max(PRICE_TEXT_MAX).optional();

export const CATALOG_MAX = 96;

export const catalogItemSchema = z.strictObject({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(200).optional(),
  // Prices only come from the form; the AI never writes one.
  price,
  category: z.string().trim().min(1).max(40).optional(),
  image: imageSchema.optional(),
});
export type CatalogItem = z.infer<typeof catalogItemSchema>;

export const catalogContentSchema = z.strictObject({
  title,
  intro,
  // E64: a products page and a price list of before (48 each) fit together.
  items: z.array(catalogItemSchema).max(CATALOG_MAX),
});

export const portfolioContentSchema = z.strictObject({
  title,
  intro,
  items: z
    .array(
      z.strictObject({
        title: z.string().trim().min(1).max(60),
        text: z.string().trim().max(200).optional(),
        image: imageSchema,
      }),
    )
    .max(24),
});

export const teamContentSchema = z.strictObject({
  title,
  intro,
  members: z
    .array(
      z.strictObject({
        name: z.string().trim().min(1).max(60),
        role: z.string().trim().max(60).optional(),
        // Role and bio share one card text of 200 (blocks.ts): 60 + ". " + 130 fits.
        bio: z.string().trim().max(130).optional(),
        image: imageSchema.optional(),
      }),
    )
    .max(16),
});

export const coursesContentSchema = z.strictObject({
  title,
  intro,
  items: z
    .array(
      z.strictObject({
        name: z.string().trim().min(1).max(60),
        // Schedule and description share one card text of 200: 60 + " · " + 130 fits.
        description: z.string().trim().max(130).optional(),
        schedule: z.string().trim().max(60).optional(),
        price,
        image: imageSchema.optional(),
      }),
    )
    .max(24),
});

export const beforeAfterContentSchema = z.strictObject({
  title,
  intro,
  items: z
    .array(
      z.strictObject({
        before: imageSchema,
        after: imageSchema,
        caption: z.string().trim().max(120).optional(),
      }),
    )
    .max(12),
});

export const areasContentSchema = z.strictObject({ title, intro });

export const brandsContentSchema = z.strictObject({
  title,
  intro,
  // Names only: a third-party logo is never drawn (AI rules, CLAUDE.md).
  items: z.array(z.strictObject({ name: z.string().trim().min(1).max(40) })).max(30),
});

/** The about page's extras; its title and main text stay in `sections.sobre`. */
export const aboutExtrasSchema = z.strictObject({
  history: z.string().trim().max(1200).optional(),
  values: z.array(z.string().trim().min(1).max(80)).max(6),
  // Numbers only from the client ("25 anos", "3 lojas"), never written by the AI.
  numbers: z
    .array(
      z.strictObject({
        value: z.string().trim().min(1).max(12),
        label: z.string().trim().min(1).max(40),
      }),
    )
    .max(4),
});

type Counted = { [key: string]: unknown };

function page<Id extends OwnPageId, Content extends z.ZodType<Counted>>(
  id: Id,
  content: Content,
  minimum?: { list: string; min: number; message: string },
) {
  return z
    .strictObject({ id: z.literal(id), enabled: z.boolean(), content })
    .superRefine((value, ctx) => {
      if (!minimum || !value.enabled) return;
      const list = (value as { content: Counted }).content[minimum.list];
      if (!Array.isArray(list) || list.length < minimum.min) {
        ctx.addIssue({ code: "custom", path: ["content", minimum.list], message: minimum.message });
      }
    });
}

const atLeastOne = (list: string, message: string) => ({ list, min: 1, message });
const catalogPage = <Id extends OwnPageId>(id: Id) =>
  page(id, catalogContentSchema, atLeastOne("items", "Inclua pelo menos um item."));

export const pageSchema = z.discriminatedUnion("id", [
  page("sobre", aboutExtrasSchema),
  catalogPage("produtos"),
  catalogPage("cardapio"),
  catalogPage("precos"),
  catalogPage("pacotes"),
  catalogPage("promocoes"),
  page("portfolio", portfolioContentSchema, {
    list: "items",
    min: 3,
    message: "Inclua pelo menos 3 trabalhos.",
  }),
  page("equipe", teamContentSchema, atLeastOne("members", "Inclua pelo menos uma pessoa.")),
  page("cursos-turmas", coursesContentSchema, atLeastOne("items", "Inclua pelo menos um curso.")),
  page(
    "antes-depois",
    beforeAfterContentSchema,
    atLeastOne("items", "Inclua pelo menos um par de fotos."),
  ),
  page("areas-atendidas", areasContentSchema),
  page("marcas", brandsContentSchema, {
    list: "items",
    min: 3,
    message: "Inclua pelo menos 3 marcas.",
  }),
]);
export type Page = z.infer<typeof pageSchema>;

export const pagesSchema = z
  .array(pageSchema)
  .max(ownPageIds.length)
  .superRefine((pages, ctx) => {
    const ids = pages.map((item) => item.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: "custom", message: "Cada página só pode aparecer uma vez." });
    }
  });

export const navStyles = ["linha", "centro", "pilula", "faixa"] as const;
export type NavStyle = (typeof navStyles)[number];
