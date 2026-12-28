import { iconSvg } from "@brotasites/schema";
import { FLOAT_CSS, GUARD_CSS, RESET_CSS } from "./base.js";
import { type Content, isOrdered, type Photo } from "./content.js";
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
  /** The WhatsApp button that follows the visitor. Ours, never drawn by the model. */
  floatingWhatsApp?: boolean;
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

const floatingButton = (href: string) =>
  `<a class="bs-float" href="${escapeHtml(href)}" rel="noopener" aria-label="Conversar pelo WhatsApp"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconSvg("chat")}</svg></a>`;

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
  const floating = options.floatingWhatsApp ? options.links.whatsapp : undefined;
  const body = fillHtml(drawing.html, { content: options.content, links: options.links });
  const css = [
    "@layer reset,site;",
    tokensCss(drawing.tokens, options.fontsUrl),
    `@layer reset{${RESET_CSS}}`,
    `@layer site{${focusCss(body.photos)}\n${styles.css}}`,
    GUARD_CSS,
    floating ? FLOAT_CSS : "",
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
${body.html.trim()}${floating ? `\n${floatingButton(floating)}` : ""}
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

const filled = (value: unknown) => (Array.isArray(value) ? value.length > 0 : !!value);
const showsPath = (page: RenderedPage, prefix: string) =>
  [...page.used].some((path) => path === prefix || path.startsWith(`${prefix}.`));

/** What a kind of page holds and the drawing left out: `at` is "page" or "more.<id>". */
function missingKind(page: RenderedPage, value: unknown, at: string, links: Links): string[] {
  const kind = value as Record<string, unknown>;
  const missing = ["text", "groups", "photos", "values", "numbers", "areas"]
    .filter((key) => filled(kind[key]) && !showsPath(page, `${at}.${key}`))
    .map((key) => `${at}.${key}`);
  if (page.used.has(`${at}.groups`) && !page.used.has("item.items"))
    missing.push(`${at}.groups, its items`);
  const named = (kind.groups as { name: string }[] | undefined)?.some((group) => group.name);
  if (named && !page.used.has("item.name")) missing.push(`the names of ${at}.groups`);
  if (
    filled(kind.groups) &&
    isOrdered(String(kind.id)) &&
    links["whatsapp:item"] &&
    !page.linked.has("whatsapp:item")
  ) {
    missing.push(`a link to whatsapp:item in each item of ${at}`);
  }
  return missing;
}

const asProblems = (missing: readonly string[]): Problem[] =>
  missing.map((name) => ({ kind: "missing-content", detail: `The page never shows ${name}` }));

/** The same for an inner page, which answers for its own kind and for nothing else. */
export const missingOnInnerPage = (page: RenderedPage, content: Content, links: Links) =>
  asProblems(missingKind(page, content.page, "page", links));

/** Content the client gave that the page has to show, by slot. Photos and prices are optional. */
export function missingContent(page: RenderedPage, content: Content, links: Links): Problem[] {
  const shown = (prefix: string) => showsPath(page, prefix);
  const missing = [
    "services",
    "highlights",
    "steps",
    "faq",
    "testimonials",
    "hours",
    "about",
    "values",
    "numbers",
  ].filter((key) => filled(content[key]) && !shown(key));
  for (const [id, value] of Object.entries(content.more as Record<string, unknown>)) {
    missing.push(...missingKind(page, value, `more.${id}`, links));
  }
  for (const name of Object.keys(links)) {
    if (name.startsWith("page:") && !page.linked.has(name)) missing.push(`a link to ${name}`);
  }
  if (!shown("business.name")) missing.push("business.name");
  const business = content.business as Record<string, string>;
  if (business.address && !shown("business.address")) missing.push("business.address");
  if (business.registration && !shown("business.registration")) {
    missing.push("business.registration");
  }
  const contact = ["whatsapp", "phone", "email"].find((name) => links[name]);
  if (contact && !page.linked.has(contact)) missing.push(`a link to ${contact}`);
  return asProblems(missing);
}
