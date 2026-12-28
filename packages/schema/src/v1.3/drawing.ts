import { z } from "zod";
import { hexColorSchema } from "../primitives.js";
import { pageIds } from "./pages.js";

// E64 (docs/freeform.md): the page the AI drew, kept as data in the site's own config. It is
// filtered again every time it is rendered, so nothing here is trusted for being stored. The
// words are the site's: `texts` holds only the sentences the AI wrote, edited by the client like
// any other.

const key = z.string().regex(/^[a-z][a-z0-9-]{0,40}$/);
const source = z.string().max(90_000);
const textsSchema = z.record(key, z.string().max(800));

/** A text of the drawing as "Meu site" shows it to the client. */
export const drawingFieldSchema = z.strictObject({
  key,
  group: z.string().min(1).max(80),
  label: z.string().min(1).max(40),
  max: z.int().min(1).max(800),
  multiline: z.boolean(),
  optional: z.boolean(),
});
export type DrawingField = z.infer<typeof drawingFieldSchema>;

/** An inner page: only what differs from the home page it continues. */
export const drawnInnerSchema = z.strictObject({
  main: source,
  css: source,
  /** The CSS stands alone; without it, it comes after the home page's. */
  ownCss: z.literal(true).optional(),
  header: source.optional(),
  footer: source.optional(),
  texts: textsSchema,
  fields: z.array(drawingFieldSchema).max(120),
});

export const drawingTokensSchema = z.strictObject({
  colors: z.strictObject({
    background: hexColorSchema,
    surface: hexColorSchema,
    text: hexColorSchema,
    muted: hexColorSchema,
    primary: hexColorSchema,
    onPrimary: hexColorSchema,
    accent: hexColorSchema,
  }),
  extra: z.record(z.string().regex(/^[a-z][a-z0-9-]{0,20}$/), hexColorSchema),
  fonts: z.strictObject({
    title: z.string().min(1).max(60),
    body: z.string().min(1).max(60),
    detail: z.string().min(1).max(60).optional(),
  }),
});

export const drawingSchema = z.strictObject({
  version: z.int().min(1),
  sentence: z.string().max(300),
  tokens: drawingTokensSchema,
  texts: textsSchema,
  fields: z.array(drawingFieldSchema).max(120),
  css: source,
  header: source,
  main: source,
  footer: source,
  pages: z.partialRecord(z.enum(pageIds), drawnInnerSchema),
  /** Pages made of our own blocks because the drawing failed; the next build tries again. */
  reserve: z.array(z.enum(pageIds)).optional(),
});
export type SiteDrawing = z.infer<typeof drawingSchema>;
