import { z } from "zod";
import { hexColorSchema } from "../primitives.js";
import {
  brandSchema,
  type SiteConfig as SiteConfig12,
  siteConfigSchema as siteConfig12Schema,
  siteConfigRules,
  siteConfigShape,
} from "../v1.2/site-config.js";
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
});

export const brand13Schema = brandSchema.extend({ colorUsage: colorUsageSchema.optional() });

export const siteConfig13Schema = z
  .strictObject({
    ...siteConfigShape,
    schemaVersion: z.literal("1.3"),
    brand: brand13Schema,
    navigation: navigation13Schema,
    pages: pagesSchema,
  })
  .superRefine((config, ctx) => {
    siteConfigRules(config, ctx);
    const issue = (message: string) => ctx.addIssue({ code: "custom", path: ["pages"], message });
    const enabled = (id: string) => config.pages.some((item) => item.id === id && item.enabled);
    if (enabled("antes-depois") && !beforeAfterFamilies.includes(config.business.family)) {
      issue("Antes e depois não é usado neste tipo de negócio.");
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
