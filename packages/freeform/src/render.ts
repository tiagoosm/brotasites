import { iconSvg } from "@brotasites/schema";
import { FLOAT_CSS, GUARD_CSS, RESET_CSS } from "./base.js";
import { BLOCK_TEXTS, BLOCKS_CSS, PREVIEW_BAND, PREVIEW_CSS } from "./blocks.js";
import { type Content, isOrdered, type Photo } from "./content.js";
import { filterCss } from "./css.js";
import { escapeHtml, fillHtml, type Links } from "./html.js";
import { MOTION_BASE_CSS, MOTION_CSS } from "./motion.js";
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
  /** The page's own head (title, canonical, structured data), already safe, in place of ours. */
  head?: string;
  /** Before the payment: a band that says so, and contact links that do not open. */
  preview?: boolean;
  /** On an inner page, the home page's address. */
  homeUrl?: string;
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

const CONTACTS = new Set(["whatsapp", "whatsapp:item", "phone", "email", "instagram", "facebook"]);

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
  const floating =
    options.floatingWhatsApp && !options.preview ? options.links.whatsapp : undefined;
  const own = options.content.text as Content;
  const body = fillHtml(drawing.html, {
    content: { ...options.content, text: { ...own, ...BLOCK_TEXTS } },
    links: options.links,
    ...(options.preview ? { disabled: CONTACTS } : {}),
    ...(options.homeUrl ? { homeUrl: options.homeUrl } : {}),
  });
  const css = [
    "@layer reset,motion,site;",
    tokensCss(drawing.tokens, options.fontsUrl),
    `@layer reset{${RESET_CSS}}`,
    `@layer motion{${MOTION_CSS}}`,
    `@layer site{${focusCss(body.photos)}\n${styles.css}}`,
    MOTION_BASE_CSS,
    GUARD_CSS,
    / class="bs-block/.test(body.html) ? BLOCKS_CSS : "",
    floating ? FLOAT_CSS : "",
    options.preview ? PREVIEW_CSS : "",
  ].join("\n");
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${PAGE_CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
${options.head ?? `<meta name="robots" content="noindex">\n<title>${escapeHtml(options.title)}</title>`}
${options.description ? `<meta name="description" content="${escapeHtml(options.description)}">\n` : ""}<link rel="stylesheet" href="${escapeHtml(options.cssUrl ?? "/site.css")}">
</head>
<body>
${options.preview ? `${PREVIEW_BAND}\n` : ""}${body.html.trim()}${floating ? `\n${floatingButton(floating)}` : ""}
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

/** Something the client gave and the page never shows. `block` is what our own blocks call it. */
interface Missing {
  detail: string;
  block?: string;
}

/** What a kind of page holds and the drawing left out: `at` is "page" or "more.<id>". */
function missingKind(page: RenderedPage, value: unknown, at: string, links: Links): Missing[] {
  const kind = value as Record<string, unknown>;
  const missing: Missing[] = ["text", "groups", "photos", "values", "numbers", "areas"]
    .filter((key) => filled(kind[key]) && !showsPath(page, `${at}.${key}`))
    .map((key) => ({ detail: `${at}.${key}`, block: `${at}.${key}` }));
  if (page.used.has(`${at}.groups`) && !page.used.has("item.items"))
    missing.push({ detail: `${at}.groups, its items` });
  const named = (kind.groups as { name: string }[] | undefined)?.some((group) => group.name);
  if (named && !page.used.has("item.name")) missing.push({ detail: `the names of ${at}.groups` });
  if (
    filled(kind.groups) &&
    isOrdered(String(kind.id)) &&
    links["whatsapp:item"] &&
    !page.linked.has("whatsapp:item")
  ) {
    missing.push({ detail: `a link to whatsapp:item in each item of ${at}` });
  }
  return missing;
}

const asProblems = (missing: readonly Missing[]): Problem[] =>
  missing.map(({ detail }) => ({
    kind: "missing-content",
    detail: `The page never shows ${detail}`,
  }));

/** The same for an inner page, which answers for its own kind and for nothing else. */
export const missingOnInnerPage = (page: RenderedPage, content: Content, links: Links) =>
  asProblems(missingKind(page, content.page, "page", links));

const HOME_LISTS = [
  "services",
  "highlights",
  "steps",
  "about",
  "values",
  "numbers",
  "testimonials",
  "faq",
  "hours",
];

function missingOnHome(page: RenderedPage, content: Content, links: Links): Missing[] {
  const shown = (prefix: string) => showsPath(page, prefix);
  const missing: Missing[] = HOME_LISTS.filter((key) => filled(content[key]) && !shown(key)).map(
    (key) => ({ detail: key, block: key }),
  );
  for (const [id, value] of Object.entries(content.more as Record<string, unknown>)) {
    missing.push(...missingKind(page, value, `more.${id}`, links));
  }
  for (const name of Object.keys(links)) {
    if (name.startsWith("page:") && !page.linked.has(name)) {
      missing.push({ detail: `a link to ${name}`, block: "pages" });
    }
  }
  const business = content.business as Record<string, string>;
  for (const key of ["name", "address", "registration"]) {
    const path = `business.${key}`;
    if (business[key] && !shown(path)) missing.push({ detail: path, block: "contact" });
  }
  const contact = ["whatsapp", "phone", "email"].find((name) => links[name]);
  if (contact && !page.linked.has(contact)) {
    missing.push({ detail: `a link to ${contact}`, block: "contact" });
  }
  return missing;
}

/** Content the client gave that the page has to show, by slot. Photos and prices are optional. */
export const missingContent = (page: RenderedPage, content: Content, links: Links): Problem[] =>
  asProblems(missingOnHome(page, content, links));

/** The same, as the names `blocksFor` takes: what our own blocks can put on the page. */
export const missingBlocks = (page: RenderedPage, content: Content, links: Links): string[] => [
  ...new Set(missingOnHome(page, content, links).flatMap((item) => item.block ?? [])),
];

export const missingInnerBlocks = (page: RenderedPage, content: Content, links: Links): string[] =>
  missingKind(page, content.page, "page", links).flatMap((item) => item.block ?? []);
