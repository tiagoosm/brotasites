import type { PageId, SiteDrawing } from "@brotasites/schema/v1.3";
import { CONTRACT_VERSION, type DrawnPage } from "./contract.js";
import { textFieldsOf } from "./fields.js";

// A drawing as the site's config keeps it (packages/schema, v1.3/drawing.ts), and back.

export function storeHome(page: DrawnPage): SiteDrawing {
  return { version: CONTRACT_VERSION, ...page, fields: textFieldsOf(page), pages: {} };
}

export const homeOf = (drawing: SiteDrawing): DrawnPage => ({
  sentence: drawing.sentence,
  tokens: drawing.tokens as DrawnPage["tokens"],
  texts: drawing.texts,
  css: drawing.css,
  header: drawing.header,
  main: drawing.main,
  footer: drawing.footer,
});

/** The colors, the fonts and what an inner page shares with the home stay the home's. */
export function storeInner(drawing: SiteDrawing, id: PageId, page: DrawnPage): SiteDrawing {
  const shared = page.css.startsWith(drawing.css);
  const texts = Object.fromEntries(
    Object.entries(page.texts).filter(([key, text]) => drawing.texts[key] !== text),
  );
  const same = new Set(Object.keys(page.texts).filter((key) => !(key in texts)));
  const reserve = (drawing.reserve ?? []).filter((item) => item !== id);
  const { reserve: _old, ...rest } = drawing;
  return {
    ...rest,
    pages: {
      ...drawing.pages,
      [id]: {
        main: page.main,
        css: shared ? page.css.slice(drawing.css.length).trimStart() : page.css,
        ...(shared ? {} : { ownCss: true as const }),
        ...(page.header === drawing.header ? {} : { header: page.header }),
        ...(page.footer === drawing.footer ? {} : { footer: page.footer }),
        texts,
        fields: textFieldsOf(page, same),
      },
    },
    ...(reserve.length > 0 ? { reserve } : {}),
  };
}

export function innerOf(drawing: SiteDrawing, id: PageId): DrawnPage | undefined {
  const inner = drawing.pages[id];
  if (!inner) return undefined;
  return {
    ...homeOf(drawing),
    texts: { ...drawing.texts, ...inner.texts },
    css: inner.ownCss ? inner.css : `${drawing.css}\n${inner.css}`,
    header: inner.header ?? drawing.header,
    main: inner.main,
    footer: inner.footer ?? drawing.footer,
  };
}
