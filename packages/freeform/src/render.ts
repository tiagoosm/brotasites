import { GUARD_CSS, RESET_CSS } from "./base.js";
import type { Content, Photo } from "./content.js";
import { filterCss } from "./css.js";
import { escapeHtml, fillHtml, type Links } from "./html.js";
import type { Problem } from "./problems.js";
import { type Tokens, tokensCss } from "./tokens.js";

/** What the model draws for one page. The words are in `texts`, never in the HTML. */
export interface Drawing {
  tokens: Tokens;
  texts: Record<string, string>;
  css: string;
  html: string;
}

export interface RenderOptions {
  content: Content;
  links: Links;
  title: string;
  description?: string;
  /** Where the page finds its stylesheet and fonts. */
  cssUrl?: string;
  fontsUrl?: string;
}

export interface RenderedPage {
  html: string;
  css: string;
  problems: Problem[];
  used: Set<string>;
  linked: Set<string>;
}

/** The page's policy: no script, nothing from outside, no inline style. */
export const PAGE_CSP =
  "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'";

const focusCss = (photos: readonly Photo[]) =>
  photos
    .map((photo, at) =>
      photo.focus
        ? `[data-focus="${at}"]{object-position:${Math.round(photo.focus.x)}% ${Math.round(photo.focus.y)}%}`
        : "",
    )
    .join("");

export function renderPage(drawing: Drawing, options: RenderOptions): RenderedPage {
  const styles = filterCss(drawing.css);
  const body = fillHtml(drawing.html, { content: options.content, links: options.links });
  const css = [
    "@layer reset,site;",
    tokensCss(drawing.tokens, options.fontsUrl),
    `@layer reset{${RESET_CSS}}`,
    `@layer site{${focusCss(body.photos)}\n${styles.css}}`,
    GUARD_CSS,
  ].join("\n");
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${PAGE_CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(options.title)}</title>
${options.description ? `<meta name="description" content="${escapeHtml(options.description)}">\n` : ""}<link rel="stylesheet" href="${escapeHtml(options.cssUrl ?? "/site.css")}">
</head>
<body>
${body.html.trim()}
</body>
</html>
`;
  return {
    html,
    css,
    problems: [...styles.problems, ...body.problems],
    used: body.used,
    linked: body.linked,
  };
}

/** Content the client gave that the page has to show, by slot. Photos and prices are optional. */
export function missingContent(page: RenderedPage, content: Content, links: Links): Problem[] {
  const has = (key: string) => {
    const value = content[key];
    return Array.isArray(value) ? value.length > 0 : !!value;
  };
  const shown = (prefix: string) =>
    [...page.used].some((path) => path === prefix || path.startsWith(`${prefix}.`));
  const missing = ["services", "highlights", "faq", "hours", "about"].filter(
    (key) => has(key) && !shown(key),
  );
  if (!shown("business.name")) missing.push("business.name");
  const business = content.business as Record<string, string>;
  if (business.address && !shown("business.address")) missing.push("business.address");
  if (business.registration && !shown("business.registration")) {
    missing.push("business.registration");
  }
  const contact = ["whatsapp", "phone", "email"].find((name) => links[name]);
  if (contact && !page.linked.has(contact)) missing.push(`a link to ${contact}`);
  return missing.map((name) => ({
    kind: "missing-content",
    detail: `The page never shows ${name}`,
  }));
}
