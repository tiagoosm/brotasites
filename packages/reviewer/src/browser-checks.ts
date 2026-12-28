import AxeBuilder from "@axe-core/playwright";
import { pngPixels } from "@brotasites/generator";
import { contrastRatio } from "@brotasites/schema";
import { type Browser, chromium, type Page } from "@playwright/test";
import type { Finding } from "./findings.js";
import { measureSections, type SectionFinish } from "./finish.js";
import { sitePages } from "./html-checks.js";
import { measurePolish, type PolishIssue } from "./polish.js";
import { serveDir } from "./serve.js";

// Checks in a real browser (docs/ai-and-reviewer.md, Reviewer 1): content past the screen edge at
// 360, 768 and 1280 px, accessibility (axe, WCAG 2.1 AA), 44 px touch targets, words broken in
// the middle of a heading or other large text, text cut off by its box, failed and outside
// requests, and content hidden when the visitor asks for reduced motion. Every request that does
// not go to the site itself is blocked and reported. Also returns the screenshots the reviewer
// agent looks at.

export const REVIEW_WIDTHS = [360, 768, 1280] as const;
/** Pages opened in the browser per width, the home first (E56); the static checks read all. */
export const MAX_BROWSER_PAGES = 8;
const MIN_TARGET = 44;

export interface BrowserCheckOptions {
  base?: string;
  widths?: readonly number[];
  /** Widths to take full-page screenshots at, for the agent. */
  screenshotWidths?: readonly number[];
  /** A Chromium binary; PW_CHROMIUM in the environment otherwise, else Playwright's own. */
  executablePath?: string;
  /** An open browser to reuse across sites. */
  browser?: Browser;
  /** E63: also measure the polish checks for this family (the taste regression only). */
  polish?: { family: string };
  /** E64: the page's HTML and CSS were written by the AI, without the catalog's classes. */
  freeform?: boolean;
}

export interface Screenshot {
  width: number;
  /** E56 PR 7: the page photographed, "/" for the home ("/sobre/" for an inner page). */
  path: string;
  png: Buffer;
}

/**
 * E56 PR 7: what the simulated critic measures on one page at one width (the model critic sees
 * the screenshots instead). Read in the page with one evaluate.
 */
export interface PageMetrics {
  path: string;
  width: number;
  /** Font size of the first h1 (px), 0 without one. */
  h1Px: number;
  /** The most common paragraph font size (px), display-sized paragraphs (over 1.4rem) aside. */
  bodyPx: number;
  /** The longest paragraph line, in characters, estimated from its width and font size. */
  maxLineChars: number;
  /** Height of each top-level section of the main content (px). */
  sectionHeights: number[];
  /** Images that loaded at a useful size (natural width >= 200) out of all images. */
  images: { real: number; total: number };
  /** The first primary button of the content starts above the first 900 px. */
  ctaAboveFold: boolean;
  /** E57 PR 5: the finish of each section after the hero (finish.ts). */
  sections?: SectionFinish[];
  /** E57 PR 3: on a compact hero, the text block's height over the hero's (0 to 1). */
  heroTextRatio?: number;
  /** E63: small defects that never hold a site (polish.ts), only when asked for. */
  polish?: PolishIssue[];
}

export interface BrowserResult {
  findings: Finding[];
  screenshots: Screenshot[];
  metrics: PageMetrics[];
}

type MeasuredPage = Omit<PageMetrics, "path" | "width">;

/** E57 PR 3: the text block may take at most this share of a compact hero's height. */
export const HERO_TEXT_MAX_RATIO = 0.45;
/** E57 PR 3: on the phone the hero's main button ends within this many px of the page top. */
export const HERO_FIRST_SCREEN_PX = 740;
/** E58 PR 2: on a name hero (the name, one line, the button) the text takes at most this share. */
export const HERO_NAME_TEXT_MAX_RATIO = 0.4;

export interface HeroMeasure {
  /** The text block's height over the hero's, on a compact hero. */
  ratio?: number;
  /** Bottom of the hero's first primary button, from the page top (px). */
  buttonBottom?: number;
  /** E58 PR 2: the hero is a name hero (`data-hero-text="name"`). */
  name?: boolean;
  /** E58 PR 2: visible pieces of the text block other than the name, the line and the actions. */
  extra?: number;
}

/**
 * E57 PR 3: on `#abertura.hero-compact`, the text block is the union of the boxes of its h1,
 * paragraphs, tags and actions that are not decoration (`aria-hidden`).
 */
async function measureHero(page: Page): Promise<HeroMeasure> {
  return page.evaluate(() => {
    const hero = document.querySelector("#abertura.hero-compact");
    if (!hero) return {};
    const box = hero.getBoundingClientRect();
    let top = Number.POSITIVE_INFINITY;
    let bottom = Number.NEGATIVE_INFINITY;
    for (const el of hero.querySelectorAll("h1, p, .hero-tags, .hero-actions")) {
      if (el.closest("[aria-hidden='true']")) continue;
      const rect = el.getBoundingClientRect();
      if (rect.height === 0) continue;
      top = Math.min(top, rect.top);
      bottom = Math.max(bottom, rect.bottom);
    }
    const button = hero.querySelector(".btn-primary");
    const result: { ratio?: number; buttonBottom?: number; name?: boolean; extra?: number } = {};
    if (hero.getAttribute("data-hero-text") === "name") {
      result.name = true;
      // The text block holds the name (in its fit box), the line and the actions, nothing else.
      const allowed = [".fit-title-box", ".hero-subtitle", ".hero-actions"];
      result.extra = Array.from(hero.querySelectorAll(".hero-copy > *")).filter(
        (el) =>
          !allowed.some((selector) => el.matches(selector)) &&
          el.getBoundingClientRect().height > 0 &&
          (el.textContent ?? "").trim().length > 0,
      ).length;
    }
    if (box.height > 0 && bottom > top) result.ratio = (bottom - top) / box.height;
    if (button) result.buttonBottom = button.getBoundingClientRect().bottom + window.scrollY;
    return result;
  });
}

/** E58 PR 3: the immersive hero's text over its photo and scrim (WCAG AA for normal text). */
export const HERO_SCRIM_MIN_CONTRAST = 4.5;

/**
 * E58 PR 3: on an immersive hero, the worst contrast between the text color and every pixel
 * under the text (the photo and the scrim as rendered). Each text element is photographed with
 * its letters made transparent, then put back. Undefined when the hero is not immersive.
 */
async function measureScrim(page: Page): Promise<number | undefined> {
  const selector = "#abertura.hc-immersive .hc-text :is(h1, p):not([hidden])";
  const count = await page.locator(selector).count();
  if (count === 0) return undefined;
  let worst = Number.POSITIVE_INFINITY;
  for (let i = 0; i < count; i++) {
    const element = page.locator(selector).nth(i);
    const box = await element.boundingBox();
    if (!box || box.width === 0 || box.height === 0) continue;
    const color = await element.evaluate((el) => {
      const value = getComputedStyle(el).color;
      (el as HTMLElement).style.setProperty("color", "transparent", "important");
      (el as HTMLElement).style.setProperty("text-shadow", "none", "important");
      return value;
    });
    let png: Buffer;
    try {
      png = await element.screenshot({ type: "png", animations: "disabled" });
    } finally {
      // Put the letters back whatever happens, so no later check sees transparent text.
      await element.evaluate((el) => {
        (el as HTMLElement).style.removeProperty("color");
        (el as HTMLElement).style.removeProperty("text-shadow");
      });
    }
    const text = rgbHex(color);
    if (!text) continue;
    for (const ratio of await contrastsOver(png, text)) worst = Math.min(worst, ratio);
  }
  return Number.isFinite(worst) ? worst : undefined;
}

/** The contrast of a text color with every second pixel of what is behind it. */
async function contrastsOver(png: Buffer, text: string): Promise<number[]> {
  const { data, width, height, channels } = await pngPixels(png);
  const ratios: number[] = [];
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const at = (y * width + x) * channels;
      const pixel = `#${[data[at], data[at + 1], data[at + 2]]
        .map((value) => (value ?? 0).toString(16).padStart(2, "0"))
        .join("")}`;
      ratios.push(contrastRatio(text, pixel));
    }
  }
  return ratios;
}

/** Texts measured over photos on one page: enough for a first screen and its captions. */
const MAX_PHOTO_TEXTS = 24;

/**
 * E64: on a page the AI wrote there is no class to look for. Finds every text with a photo behind
 * it, takes the letters out and measures the pixels, as measureScrim does. One text in twenty of
 * the pixels may be worse (a sparkle in the photo); large letters need 3:1 (WCAG AA).
 */
async function photoTextFindings(page: Page): Promise<PageFinding[]> {
  const texts = await page.evaluate((max) => {
    const sectionOf = (window as unknown as { __sectionOf: (el: Element) => string }).__sectionOf;
    const found: { color: string; large: boolean; where: string; text: string }[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node && found.length < max; node = walker.nextNode()) {
      const el = node.parentElement as HTMLElement | null;
      const text = (node.textContent ?? "").trim();
      if (!el || !text || el.dataset.overPhoto) continue;
      // A closed answer or a hidden menu still has a box, and no pixels to measure.
      if (!el.checkVisibility({ visibilityProperty: true })) continue;
      el.scrollIntoView({ block: "center", behavior: "instant" });
      const box = el.getBoundingClientRect();
      if (box.width < 2 || box.height < 2) continue;
      const over = [0.05, 0.5, 0.95].some((x) =>
        [0.2, 0.8].some((y) => {
          const stack = document.elementsFromPoint(
            box.left + box.width * x,
            box.top + box.height * y,
          );
          return stack.slice(stack.indexOf(el) + 1).some((below) => below.tagName === "IMG");
        }),
      );
      if (!over) continue;
      const style = getComputedStyle(el);
      const size = Number.parseFloat(style.fontSize);
      el.dataset.overPhoto = String(found.length);
      found.push({
        color: style.color,
        large: size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700),
        where: sectionOf(el),
        text: text.slice(0, 60),
      });
    }
    return found;
  }, MAX_PHOTO_TEXTS);
  const out: PageFinding[] = [];
  for (const [index, item] of texts.entries()) {
    const color = rgbHex(item.color);
    if (!color) continue;
    const element = page.locator(`[data-over-photo="${index}"]`);
    const hide = (on: boolean) =>
      element.evaluate((el, hidden) => {
        const { style } = el as HTMLElement;
        if (hidden) {
          style.setProperty("color", "transparent", "important");
          style.setProperty("text-shadow", "none", "important");
        } else {
          style.removeProperty("color");
          style.removeProperty("text-shadow");
        }
      }, on);
    // A photo decodes after it loads: without the wait the pixels behind could still be empty.
    await page.evaluate(() =>
      // Loaded ones only: decode() would wait forever for a hidden lazy photo.
      Promise.all(
        [...document.images]
          .filter((image) => image.complete)
          .map((image) => image.decode().catch(() => {})),
      ),
    );
    await hide(true);
    const png = await element
      .screenshot({ type: "png", animations: "disabled" })
      .finally(() => hide(false));
    const ratios = (await contrastsOver(png, color)).sort((a, b) => a - b);
    const ratio = ratios[Math.floor(ratios.length / 20)] ?? 21;
    const min = item.large ? 3 : 4.5;
    if (ratio >= min) continue;
    out.push({
      check: "photo-text-contrast",
      severity: "high",
      where: item.where as Finding["where"],
      message: `Texto sem contraste sobre a foto (${ratio.toFixed(1)}:1, mínimo ${min}:1): "${item.text}".`,
    });
  }
  return out;
}

const rgbHex = (css: string): string | undefined => {
  const match = css.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return undefined;
  return `#${match
    .slice(1, 4)
    .map((value) => Number(value).toString(16).padStart(2, "0"))
    .join("")}`;
};

/** E58 PR 3: the immersive hero's measured contrast, blocking under 4.5:1. */
export function scrimFindings(worst: number | undefined, width: number): Finding[] {
  if (worst === undefined || worst >= HERO_SCRIM_MIN_CONTRAST) return [];
  return [
    {
      check: "hero-scrim-contrast",
      severity: "high",
      where: "hero",
      width,
      message: `Texto do topo sem contraste sobre a foto (${worst.toFixed(1)}:1, mínimo 4,5:1).`,
    },
  ];
}

/** E58 PR 4: the footer's visible texts and the site's two fonts, as the page computed them. */
export interface FooterFonts {
  /** The first family of `--font-body` and `--font-heading`. */
  body: string;
  heading: string;
  /** Each visible text in the footer with the first family it is drawn in. */
  texts: { family: string; text: string }[];
}

/** The first family of a CSS font stack, unquoted and in lower case. */
export function firstFamily(stack: string): string {
  return (stack.split(",")[0] ?? "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .toLowerCase();
}

/** E58 PR 4: footer text in any font but the site's body or heading font blocks the site. */
export function footerFontFindings(fonts: FooterFonts, width: number): Finding[] {
  const allowed = new Set([firstFamily(fonts.body), firstFamily(fonts.heading)]);
  // A page without the catalog's tokens (no fonts to compare with) is not judged here.
  allowed.delete("");
  if (allowed.size === 0) return [];
  const odd = fonts.texts.filter((item) => !allowed.has(firstFamily(item.family)));
  const first = odd[0];
  if (!first) return [];
  const families = [...new Set(odd.map((item) => item.family.split(",")[0]?.trim() ?? ""))];
  return [
    {
      check: "footer-font",
      severity: "high",
      where: "page",
      width,
      message: `Rodapé com fonte diferente do site (${families.join(", ")}): "${first.text}".`,
    },
  ];
}

async function measureFooterFonts(page: Page): Promise<FooterFonts> {
  return page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const texts: { family: string; text: string }[] = [];
    for (const footer of document.querySelectorAll("footer")) {
      const walker = document.createTreeWalker(footer, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const parent = node.parentElement;
        const text = (node.textContent ?? "").trim();
        if (!parent || !text || parent.closest("[aria-hidden=true]")) continue;
        const rect = parent.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2) continue;
        texts.push({ family: getComputedStyle(parent).fontFamily, text: text.slice(0, 40) });
      }
    }
    return {
      body: root.getPropertyValue("--font-body"),
      heading: root.getPropertyValue("--font-heading"),
      texts,
    };
  });
}

export function heroFindings(hero: HeroMeasure, width: number): Finding[] {
  const findings: Finding[] = [];
  const max = hero.name ? HERO_NAME_TEXT_MAX_RATIO : HERO_TEXT_MAX_RATIO;
  if (width >= 1024 && hero.ratio !== undefined && hero.ratio > max) {
    findings.push({
      check: "hero-text-area",
      severity: "high",
      where: "hero",
      message: `Texto ocupa ${Math.round(hero.ratio * 100)}% da altura do topo (máximo ${Math.round(max * 100)}%).`,
    });
  }
  if (hero.name && (hero.extra ?? 0) > 0) {
    findings.push({
      check: "hero-extra-text",
      severity: "high",
      where: "hero",
      width,
      message: "O topo deve ter só o nome, a linha do negócio e o botão.",
    });
  }
  if (width <= 480 && hero.buttonBottom !== undefined && hero.buttonBottom > HERO_FIRST_SCREEN_PX) {
    findings.push({
      check: "hero-first-screen",
      severity: "high",
      where: "hero",
      message: "O botão do topo fica fora da primeira tela do celular.",
    });
  }
  return findings;
}

async function measure(page: Page): Promise<MeasuredPage> {
  return page.evaluate(() => {
    const px = (el: Element) => Number.parseFloat(getComputedStyle(el).fontSize) || 0;
    const h1 = document.querySelector("h1");
    const sizes = new Map<number, number>();
    let maxLineChars = 0;
    for (const p of Array.from(document.querySelectorAll("p"))) {
      const text = (p.textContent ?? "").trim();
      if (!text) continue;
      const size = px(p);
      sizes.set(size, (sizes.get(size) ?? 0) + text.length);
      // An average character is about half the font size wide.
      const chars = Math.min(
        text.length,
        Math.round(p.getBoundingClientRect().width / (size * 0.5)),
      );
      if (chars > maxLineChars) maxLineChars = chars;
    }
    // E57 PR 5: a long lead set in display type is not body text. Body copy is the most common
    // size up to 1.4rem; only a page with nothing that small falls back to every paragraph.
    const rootPx = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const common = (entries: [number, number][]) => entries.sort((a, b) => b[1] - a[1])[0]?.[0];
    const bodyPx =
      common([...sizes.entries()].filter(([size]) => size <= rootPx * 1.4)) ??
      common([...sizes.entries()]) ??
      16;
    const sections = Array.from(document.querySelectorAll("main section")).filter(
      (section) => !section.parentElement?.closest("main section"),
    );
    const images = Array.from(document.images);
    const cta =
      document.querySelector("main a.btn-primary") ?? document.querySelector("a.btn-primary");
    return {
      h1Px: h1 ? px(h1) : 0,
      bodyPx,
      maxLineChars,
      sectionHeights: sections.map((section) => Math.round(section.getBoundingClientRect().height)),
      images: {
        real: images.filter((img) => img.complete && img.naturalWidth >= 200).length,
        total: images.length,
      },
      ctaAboveFold: cta ? cta.getBoundingClientRect().top + window.scrollY < 900 : false,
    };
  });
}

/**
 * E39: Trigger.dev bundles the jobs with esbuild's keepNames, which wraps named functions in
 * `__name(fn, "name")` calls. Functions handed to page.evaluate are serialized and run in
 * Chromium, where that helper does not exist: "__name is not defined". This shim defines it in
 * every page before any of our code runs. It is a string on purpose: a function here would be
 * bundled, and wrapped, too. Every context we open registers it (browser-checks.ts and the jobs'
 * screenshots).
 */
export const KEEP_NAMES_SHIM =
  "globalThis.__name = globalThis.__name || function (target) { return target; };";

/** Section of an element: the section id, "hero" for the opening, "page" for header and footer. */
const sectionScript = `
  window.__sectionOf = (el) => {
    const section = el.closest("section[id]");
    if (!section) return "page";
    return section.id === "abertura" ? "hero" : section.id;
  };
`;

async function scrollThrough(page: Page) {
  await page.evaluate(async () => {
    for (
      let y = 0;
      y < document.documentElement.scrollHeight;
      y += Math.max(200, innerHeight * 0.8)
    ) {
      scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    scrollTo(0, 0);
  });
}

type PageFinding = Omit<Finding, "width">;

async function layoutFindings(page: Page): Promise<PageFinding[]> {
  return page.evaluate((min) => {
    const sectionOf = (window as unknown as { __sectionOf: (el: Element) => string }).__sectionOf;
    const out: {
      check: string;
      severity: "low" | "medium" | "high";
      where: string;
      message: string;
    }[] = [];
    const seen = new Set<string>();
    const push = (item: (typeof out)[number]) => {
      const key = `${item.check}|${item.where}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(item);
    };
    const visible = (el: Element) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return (
        rect.width >= 2 &&
        rect.height >= 2 &&
        style.visibility !== "hidden" &&
        style.display !== "none" &&
        // Inside a closed <details> (the phone menu) Chromium keeps a box but shows nothing.
        (el as Element & { checkVisibility?: () => boolean }).checkVisibility?.() !== false
      );
    };
    const describe = (el: Element) =>
      (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 60);

    // Content past the edge of the screen: it scrolls sideways or, where the page clips it
    // (body and sections use overflow-x: clip), it is cut off. Decorative pieces are
    // aria-hidden and may bleed out on purpose.
    for (const el of document.body.querySelectorAll("*")) {
      if (!visible(el) || el.closest("[aria-hidden=true]")) continue;
      const ownText = [...el.childNodes].some(
        (node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim(),
      );
      if (!ownText && !["IMG", "PICTURE", "VIDEO", "svg", "BUTTON", "A"].includes(el.tagName))
        continue;
      const rect = el.getBoundingClientRect();
      if (rect.right > innerWidth + 1 || rect.left < -1) {
        push({
          check: "overflow",
          severity: "high",
          where: sectionOf(el),
          message: `Conteúdo passa da borda da tela (${el.tagName.toLowerCase()}: "${describe(el)}").`,
        });
      }
    }

    // Text cut off by its own box.
    for (const el of document.body.querySelectorAll(
      "h1,h2,h3,h4,p,li,a,button,summary,dt,dd,span,strong",
    )) {
      if (!visible(el) || !(el.textContent ?? "").trim()) continue;
      const style = getComputedStyle(el);
      const clips =
        /(hidden|clip)/.test(style.overflowX + style.overflowY) ||
        style.textOverflow === "ellipsis" ||
        style.getPropertyValue("-webkit-line-clamp") !== "none";
      if (!clips) continue;
      if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2) {
        push({
          check: "cut-off-text",
          severity: "medium",
          where: sectionOf(el),
          message: `Texto cortado: "${describe(el)}".`,
        });
      }
    }

    // A word broken in the middle of a heading or of other large text (a title too large for its
    // column, in a browser without Portuguese hyphenation). Breaks at a hyphen the word already
    // has are fine.
    const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = words.nextNode(); node; node = words.nextNode()) {
      const parent = node.parentElement;
      if (!parent || !visible(parent) || parent.closest("[aria-hidden=true],script,style"))
        continue;
      const large =
        parent.closest("h1,h2,h3") || Number.parseFloat(getComputedStyle(parent).fontSize) >= 28;
      if (!large) continue;
      const text = node.textContent ?? "";
      for (const match of text.matchAll(/[^\s\-\u2010-\u2014]{4,}/g)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const tops = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
        if (tops.size > 1) {
          push({
            check: "broken-word",
            severity: "medium",
            where: sectionOf(parent),
            message: `Palavra quebrada no meio: "${match[0]}".`,
          });
        }
      }
    }

    // Touch targets: buttons and links that stand alone must be at least 44 x 44 px.
    for (const el of document.body.querySelectorAll(
      "a[href],button,summary,[role=button],input,select",
    )) {
      if (!visible(el)) continue;
      const style = getComputedStyle(el);
      // Links inside a sentence are exempt (WCAG 2.5.8, inline).
      if (style.display === "inline" && el.parentElement?.closest("p,li,dd,blockquote")) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < min - 0.5 || rect.height < min - 0.5) {
        push({
          check: "touch-target",
          severity: "medium",
          where: sectionOf(el),
          message: `Área de toque de ${Math.round(rect.width)}×${Math.round(rect.height)} px: "${describe(el) || el.getAttribute("aria-label") || el.tagName.toLowerCase()}".`,
        });
      }
    }
    return out as {
      check: string;
      severity: "low" | "medium" | "high";
      where: Finding["where"];
      message: string;
    }[];
  }, MIN_TARGET);
}

async function hiddenContent(page: Page): Promise<PageFinding[]> {
  return page.evaluate(() => {
    const sectionOf = (window as unknown as { __sectionOf: (el: Element) => string }).__sectionOf;
    const hidden: { check: string; severity: "high"; where: string; message: string }[] = [];
    const seen = new Set<string>();
    for (const el of document.querySelectorAll("main *")) {
      if (!(el.textContent ?? "").trim() && el.tagName !== "IMG") continue;
      const style = getComputedStyle(el);
      if (Number(style.opacity) < 0.05 || style.visibility === "hidden") {
        const rect = el.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2) continue;
        const where = sectionOf(el);
        if (seen.has(where)) continue;
        seen.add(where);
        hidden.push({
          check: "reduced-motion",
          severity: "high",
          where,
          message: "Com movimento reduzido, parte do conteúdo continua invisível.",
        });
      }
    }
    return hidden as unknown as PageFinding[];
  });
}

export async function checkInBrowser(
  distDir: string,
  options: BrowserCheckOptions = {},
): Promise<BrowserResult> {
  const server = await serveDir(distDir, options.base ?? "/");
  // The home page and up to MAX_BROWSER_PAGES - 1 more (E56): the static checks read them all.
  const pages = sitePages(distDir).slice(0, MAX_BROWSER_PAGES);
  const own = !options.browser;
  const executablePath = options.executablePath ?? process.env.PW_CHROMIUM;
  // In a container /dev/shm is small (E37): Chromium uses /tmp instead. The sandbox stays on.
  const browser =
    options.browser ??
    (await chromium.launch({
      args: ["--disable-dev-shm-usage"],
      ...(executablePath ? { executablePath } : {}),
    }));
  const findings: Finding[] = [];
  const screenshots: Screenshot[] = [];
  const metrics: PageMetrics[] = [];
  const origin = new URL(server.url).origin;
  try {
    for (const width of options.widths ?? REVIEW_WIDTHS) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
        locale: "pt-BR",
        timezoneId: "America/Sao_Paulo",
      });
      await context.addInitScript(KEEP_NAMES_SHIM);
      const outside = new Set<string>();
      const broken = new Set<string>();
      await context.route("**/*", (route) => {
        const url = route.request().url();
        if (url.startsWith(origin)) return route.continue();
        outside.add(url);
        return route.abort();
      });
      const page = await context.newPage();
      await page.addInitScript(sectionScript);
      page.on("response", (response) => {
        if (response.status() >= 400)
          broken.add(`${response.status()} ${response.url().slice(origin.length)}`);
      });
      page.on("requestfailed", (request) => {
        if (request.url().startsWith(origin))
          broken.add(`falhou ${request.url().slice(origin.length)}`);
      });
      for (const sitePage of pages) {
        // Page findings name the page, except on the home (1.2 sites have only that one).
        const label = sitePage.path ? ` (página /${sitePage.path})` : "";
        const push = (item: Finding) =>
          findings.push({ ...item, width, message: `${item.message}${label}` });
        await page.goto(server.url + sitePage.path, { waitUntil: "load" });
        await page.evaluate(() => document.fonts.ready);
        await scrollThrough(page);
        await page.waitForLoadState("networkidle");

        for (const item of await layoutFindings(page)) push(item);
        for (const item of await hiddenContent(page)) push(item);

        const axe = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        for (const violation of axe.violations) {
          const where = await page
            .locator(violation.nodes[0]?.target.join(" ") ?? "body")
            .first()
            .evaluate((el) =>
              (window as unknown as { __sectionOf: (el: Element) => string }).__sectionOf(el),
            )
            .catch(() => "page");
          push({
            check: `axe:${violation.id}`,
            severity:
              violation.impact === "critical" || violation.impact === "serious" ? "high" : "medium",
            where: where as Finding["where"],
            message: `Acessibilidade: ${violation.help} (${violation.nodes.length} elemento(s)).`,
          });
        }

        if (options.freeform) {
          for (const item of await photoTextFindings(page)) push(item);
        }
        const hero = await measureHero(page);
        for (const item of heroFindings(hero, width)) push(item);
        const scrim = await measureScrim(page);
        for (const item of scrimFindings(scrim, width)) push(item);
        if (!options.freeform) {
          for (const item of footerFontFindings(await measureFooterFonts(page), width)) push(item);
        }

        const path = `/${sitePage.path}`;
        const measured = await measure(page);
        metrics.push({
          path,
          width,
          ...measured,
          // A low-severity rubric: a failure here never stops the mandatory checks.
          sections: await measureSections(page, measured.bodyPx).catch(() => undefined),
          ...(hero.ratio !== undefined ? { heroTextRatio: hero.ratio } : {}),
          ...(options.polish ? { polish: await measurePolish(page, options.polish.family) } : {}),
        });
        // E56 PR 7: every page is photographed for the critic, not only the home.
        if ((options.screenshotWidths ?? [360, 1280]).includes(width)) {
          const height = await page.evaluate(() => document.documentElement.scrollHeight);
          screenshots.push({
            width,
            path,
            png: await page.screenshot({ fullPage: height <= 7000, type: "png" }),
          });
        }
      }

      for (const url of outside) {
        findings.push({
          check: "external-request",
          severity: "high",
          security: true,
          where: "page",
          width,
          message: `A página tentou carregar ${url.slice(0, 100)}.`,
        });
      }
      for (const item of broken) {
        findings.push({
          check: "broken-request",
          severity: "high",
          where: "page",
          width,
          message: `Requisição com erro: ${item}.`,
        });
      }

      await context.close();
    }
  } finally {
    if (own) await browser.close();
    await server.close();
  }
  return { findings: dedupe(findings), screenshots, metrics };
}

/** One finding per check and place, keeping the widths it happened at in the message. */
function dedupe(findings: Finding[]): Finding[] {
  const byKey = new Map<string, Finding & { widths: number[] }>();
  for (const finding of findings) {
    const key = `${finding.check}|${finding.where}|${finding.message}`;
    const existing = byKey.get(key);
    if (existing) {
      if (finding.width) existing.widths.push(finding.width);
    } else {
      byKey.set(key, { ...finding, widths: finding.width ? [finding.width] : [] });
    }
  }
  return [...byKey.values()].map(({ widths, ...finding }) => ({
    ...finding,
    width: widths[0],
    message: widths.length > 1 ? `${finding.message} (${widths.join(", ")} px)` : finding.message,
  }));
}
