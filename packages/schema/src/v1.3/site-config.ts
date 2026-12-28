import { z } from "zod";
import { hexColorSchema } from "../primitives.js";
import {
  brandSchema,
  designSchema,
  type SiteConfig as SiteConfig12,
  siteConfigSchema as siteConfig12Schema,
  siteConfigRules,
  siteConfigShape,
} from "../v1.2/site-config.js";
import { drawingSchema } from "./drawing.js";
import {
  heroIssueMessages,
  heroTextIssues,
  nameHeroIssueMessages,
  nameHeroIssues,
} from "./hero.js";
import { SCRIM_STEPS } from "./hero-photo.js";
import { beforeAfterFamilies, navStyles, pagesSchema } from "./pages.js";

// Schema 1.3 (docs/schema-1.3.md): the 1.2 config plus `pages` and an optional navbar style.
// 1.2 configs keep validating and render as before; nothing is migrated (E56 PR 5a).

export const navigation13Schema = z.strictObject({
  sticky: z.boolean(),
  ctaLabel: z.string().trim().min(1).max(30),
  // The engine does not choose it yet: without it the template follows the personality.
  style: z.enum(navStyles).optional(),
});

/**
 * E57 PR 1: where each color the client chose is used on the approved palette (1st primary,
 * 2nd support, 3rd detail), and whether the first two merge for a color-blind visitor.
 * Written at build only when the palette holds the chosen colors exactly; the reviewer's
 * "cor da marca alterada" check reads it.
 */
export const colorUsageSchema = z.strictObject({
  colors: z
    .array(
      z.strictObject({
        hex: hexColorSchema,
        role: z.enum(["primary", "support", "detail"]),
        usage: z.enum(["text", "button", "band", "decorative"]),
      }),
    )
    .min(1)
    .max(3),
  cvdMerge: z.boolean(),
  /**
   * E59 PR 2: how the approved direction treats the chosen colors: the hue kept and the tone
   * moved, or one of them exact on an inverted page. Absent: all exact.
   */
  rule: z.enum(["evolved", "contrast"]).optional(),
});

/**
 * E57 PR 2: the logo as measured at build and the header decision taken from it (catalog
 * `logoHeader`). Written only for directions drawn after E57 PR 2; the reviewer re-derives it.
 */
export const logoFactsSchema = z.strictObject({
  background: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("solid"), hex: hexColorSchema }),
    z.strictObject({ kind: z.literal("transparent") }),
    z.strictObject({ kind: z.literal("complex"), border: hexColorSchema }),
  ]),
  content: z.strictObject({
    tone: z.enum(["light", "dark", "mixed"]),
    color: hexColorSchema,
  }),
  aspect: z.number().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  shape: z.enum(["wide", "square", "regular"]),
  lowResolution: z.boolean(),
});

export const logoHeaderSchema = z.strictObject({
  background: hexColorSchema,
  text: z.enum(["#111111", "#FFFFFF", "#000000"]),
  buttonBg: hexColorSchema,
  buttonFg: hexColorSchema,
  plate: z.strictObject({ color: hexColorSchema }).nullable(),
  source: z.enum(["site", "logo", "picked"]),
});

/**
 * E57 PR 2: the library font closest to the logo's letters (the logo_style task). `applied`
 * says whether the headings use it; the product never claims it is the logo's own font.
 */
export const fontMatchSchema = z.strictObject({
  fontId: z.string().min(1).max(60),
  confidence: z.number().min(0).max(1),
  reason: z.string().trim().min(1).max(200),
  applied: z.boolean(),
  hasText: z.boolean().nullable(),
});

export const brand13Schema = brandSchema.extend({
  colorUsage: colorUsageSchema.optional(),
  logo: z
    .strictObject({
      facts: logoFactsSchema,
      header: logoHeaderSchema,
      /** Whether the logo has letters (the logo_style answer); false shows the name beside it. */
      hasText: z.boolean().optional(),
    })
    .optional(),
  fontMatch: fontMatchSchema.optional(),
});

/**
 * E57 PR 3: `heroText: "compact"` marks a config built since the compact hero. With it the
 * schema enforces the hero limits (hero.ts) and the templates draw the compact hero; stored
 * configs without it keep their text and look. E58 PR 2: `"name"` is the name hero (hero.ts):
 * the business name, one line of the client's facts and the button, for directions drawn since.
 */
export const design13Schema = designSchema.extend({
  heroText: z.enum(["compact", "name"]).optional(),
  /**
   * E58 PR 3: the immersive hero's measured photo (hero-photo.ts): the crop's center and the
   * scrim opacity that keeps the text readable on the worst pixel. Written by the build only.
   */
  heroPhoto: z
    .strictObject({
      focus: z.string().regex(/^(100|[1-9]?\d)% (100|[1-9]?\d)%$/),
      scrim: z.number().refine((value) => (SCRIM_STEPS as readonly number[]).includes(value)),
    })
    .optional(),
  /**
   * E57 PR 4: `footer: "rich"` marks a config built since the new footer (four styles, contact,
   * hours and the call band); stored configs without it keep the old footer. E58 PR 4:
   * `"unified"` marks a config built since the footer took the logo's colors, the phone order
   * and one spacing scale; stored `"rich"` configs keep the E57 layout.
   */
  footer: z.enum(["rich", "unified"]).optional(),
  /**
   * E57 PR 5: `sections: "rich"` marks a config built since the richer sections (short tags,
   * cards with depth, "Pedir" on services, numerals, the brand band on the closing call);
   * stored configs without it keep the earlier sections.
   */
  sections: z.literal("rich").optional(),
  /**
   * E60: `titles: "fit"` draws a section or card title smaller until its longest word fits the
   * column, for directions drawn since (`features.fitTitles`); stored configs without it keep
   * the size they had.
   */
  titles: z.literal("fit").optional(),
  /**
   * E63: `finish: "fine"` draws the details put right since (`features.fineFinish`): icons and
   * tags of the business's own trade, content aligned with its title, full photo grids, the
   * header's button in one line. Stored configs without it stay as they were.
   */
  finish: z.literal("fine").optional(),
});

export const siteConfig13Schema = z
  .strictObject({
    ...siteConfigShape,
    schemaVersion: z.literal("1.3"),
    brand: brand13Schema,
    design: design13Schema,
    navigation: navigation13Schema,
    pages: pagesSchema,
    /** E64: the page the AI drew. Without it the site is built from the catalog. */
    drawing: drawingSchema.optional(),
    /**
     * E64: the sample the client chose could not be finished and the catalog made the site. The
     * client accepts it before paying.
     */
    drawingDropped: z.literal(true).optional(),
  })
  .superRefine((config, ctx) => {
    siteConfigRules(config, ctx);
    const issue = (message: string) => ctx.addIssue({ code: "custom", path: ["pages"], message });
    const enabled = (id: string) => config.pages.some((item) => item.id === id && item.enabled);
    if (enabled("antes-depois") && !beforeAfterFamilies.includes(config.business.family)) {
      issue("Antes e depois não é usado neste tipo de negócio.");
    }
    if (config.design.heroText === "name") {
      const index = config.sections.findIndex((section) => section.id === "hero");
      for (const item of nameHeroIssues(config)) {
        ctx.addIssue({
          code: "custom",
          path: ["sections", index, "content", item === "title" ? "title" : "subtitle"],
          message: nameHeroIssueMessages[item],
        });
      }
    }
    if (config.design.heroText === "compact") {
      const index = config.sections.findIndex((section) => section.id === "hero");
      const hero = config.sections[index];
      if (hero?.id === "hero") {
        for (const item of heroTextIssues(hero.content)) {
          const field = item.startsWith("title") ? "title" : "subtitle";
          ctx.addIssue({
            code: "custom",
            path: ["sections", index, "content", field],
            message: heroIssueMessages[item],
          });
        }
      }
    }
  });

export type SiteConfig13 = z.infer<typeof siteConfig13Schema>;

export type AnyParse =
  | { success: true; version: "1.2"; config: SiteConfig12 }
  | { success: true; version: "1.3"; config: SiteConfig13 }
  | { success: false; error: z.ZodError };

/** Reads a 1.2 or a 1.3 config; the version decides the schema. */
export function parseAnySiteConfig(input: unknown): AnyParse {
  const version = (input as { schemaVersion?: unknown } | null)?.schemaVersion;
  if (version === "1.3") {
    const result = siteConfig13Schema.safeParse(input);
    return result.success
      ? { success: true, version: "1.3", config: result.data }
      : { success: false, error: result.error };
  }
  const result = siteConfig12Schema.safeParse(input);
  return result.success
    ? { success: true, version: "1.2", config: result.data }
    : { success: false, error: result.error };
}

/** A config of either version, for the stages that read both (E56 PR 5b). */
export type AnySiteConfig = SiteConfig12 | SiteConfig13;

/** `safeParse` for either version: the version decides the schema. */
export function safeParseAnySiteConfig(
  input: unknown,
): { success: true; data: AnySiteConfig } | { success: false; error: z.ZodError } {
  const result = parseAnySiteConfig(input);
  return result.success ? { success: true, data: result.config } : result;
}
