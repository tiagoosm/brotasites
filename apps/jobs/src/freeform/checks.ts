import { cp, mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { checkFacts, checkStyle, playbookFor, sourceTexts, specificsOf } from "@brotasites/ai";
import {
  contentOf,
  type DrawnPage,
  fontFiles,
  missingContent,
  missingOnInnerPage,
  pageHtml,
  renderPage,
} from "@brotasites/freeform";
import { pngPixels } from "@brotasites/generator";
import { checkInBrowser, serveDir } from "@brotasites/reviewer";
import type { Browser } from "@playwright/test";
import { type Subject, stressed } from "./businesses.js";
import { fitTitles } from "./fit.js";
import { factInput, problemText } from "./prompts.js";

// Every drawing of the prototype goes through here before anyone sees it (E64, step 6): the
// filter, the facts, five widths in Chromium and, for whole pages, difficult data.

/**
 * The catalog's fonts. In the Trigger.dev image the code is a bundle, so the folder is found from
 * the working directory, where the package was copied as files (trigger.config.ts).
 */
const fontsDir = () =>
  join(
    dirname(
      createRequire(join(process.cwd(), "index.js")).resolve("@brotasites/catalog/package.json"),
    ),
    "fonts",
  );

export const WIDTHS = [360, 390, 768, 1280, 1920] as const;
const STRESS_WIDTHS = [360, 1280] as const;

export interface CheckOptions {
  /** The folder the images are in already (`images/`); the page is written there. */
  dir: string;
  browser: Browser;
  /** An inner page, written to its own folder; the home without it. */
  page?: string;
  /** A whole page: nothing of the client's may be missing, and difficult data is tried. */
  whole: boolean;
  /** Without the difficult data: a rebuild after a client's change. */
  quick?: boolean;
}

export interface WriteOptions {
  dir: string;
  browser: Browser;
  page?: string;
  whole?: boolean;
  /** The folder the site is served in; the photos and links of `prepared` already have it. */
  base?: string;
  preview?: boolean;
  /** The page's own head, from the catalog's build underneath (site.ts). */
  head?: string;
}

/** The page with this site's data in its slots. */
export function renderDrawn(
  prepared: Subject,
  drawn: DrawnPage,
  options: Pick<WriteOptions, "page" | "base" | "preview" | "head"> = {},
) {
  const base = options.base ?? "/";
  const content = contentOf(prepared.config, {
    photos: prepared.photos,
    texts: drawn.texts,
    ...(options.page ? { page: options.page } : {}),
  });
  const page = renderPage(
    { tokens: drawn.tokens, texts: drawn.texts, css: drawn.css, html: pageHtml(drawn) },
    {
      content,
      links: prepared.links,
      title: prepared.config.business.name,
      cssUrl: `${base}${options.page ? `${options.page}/` : ""}site.css`,
      fontsUrl: `${base}fonts/`,
      floatingWhatsApp: prepared.config.integrations?.whatsappFloatingButton ?? true,
      ...(options.page ? { homeUrl: base } : {}),
      ...(options.preview ? { preview: true } : {}),
      ...(options.head ? { head: options.head } : {}),
    },
  );
  return { page, content };
}

/** Writes the page as a static site, its titles fitted, and returns what the filter found. */
export async function writePage(
  prepared: Subject,
  drawn: DrawnPage,
  options: WriteOptions,
): Promise<string[]> {
  const { page, content } = renderDrawn(prepared, drawn, options);
  const out = join(options.dir, options.page ?? "");
  await mkdir(out, { recursive: true });
  await writeFile(join(out, "index.html"), page.html);
  await writeFile(join(out, "site.css"), page.css);
  for (const file of fontFiles(drawn.tokens)) {
    const target = join(options.dir, "fonts", file);
    await mkdir(dirname(target), { recursive: true });
    await cp(join(fontsDir(), file), target);
  }
  await fitTitles(options.browser, options.dir, options.page, options.base);
  // An inner page shows its own content; the home answers for the rest.
  const missing = options.page
    ? missingOnInnerPage(page, content, prepared.links)
    : options.whole
      ? missingContent(page, content, prepared.links)
      : [];
  return [...page.problems, ...missing].map(problemText);
}

/** What the sentences say that the data does not. The client's own sentences are theirs. */
export function textProblems(prepared: Subject, drawn: DrawnPage, page?: string): string[] {
  const input = factInput(prepared);
  const typed = new Set(prepared.config.ai.userEditedFields);
  const texts = Object.fromEntries(
    Object.entries(drawn.texts).filter(
      ([key]) =>
        !typed.has(`drawing.texts.${key}`) &&
        !(page && typed.has(`drawing.pages.${page}.texts.${key}`)),
    ),
  );
  const playbook = playbookFor(prepared.config.business.family);
  return [
    ...checkFacts(texts, { texts: sourceTexts(input) }).map(
      (item) => `texts.${item.field}: "${item.value}" is not in the data (${item.kind})`,
    ),
    ...checkStyle(texts, playbook.banned, specificsOf(input), [], {
      name: prepared.config.business.name,
    }).map((item) => `texts.${item.field}: ${item.kind} "${item.value}"`),
  ];
}

async function browserProblems(
  dir: string,
  browser: Browser,
  widths: readonly number[],
): Promise<string[]> {
  const { findings } = await checkInBrowser(dir, {
    browser,
    widths,
    screenshotWidths: [],
    freeform: true,
  });
  return findings
    .filter((item) => item.severity !== "low")
    .map(
      (item) => `${item.check} at ${item.width ?? "all"} px, in #${item.where}: ${item.message}`,
    );
}

export async function checkDrawing(
  prepared: Subject,
  drawn: DrawnPage,
  options: CheckOptions,
): Promise<string[]> {
  const problems = [
    ...(await writePage(prepared, drawn, options)),
    ...textProblems(prepared, drawn, options.page),
    ...(await browserProblems(options.dir, options.browser, WIDTHS)),
  ];
  // Difficult data only once the page is right with its own: one cause at a time.
  if (options.whole && !options.quick && !options.page && problems.length === 0) {
    for (const item of stressed(prepared)) {
      const dir = join(options.dir, "..", "stress");
      await cp(join(options.dir, "images"), join(dir, "images"), { recursive: true });
      await writePage(item.prepared, drawn, { dir, browser: options.browser });
      const found = await browserProblems(dir, options.browser, STRESS_WIDTHS);
      problems.push(...found.map((text) => `With ${item.name}: ${text}`));
    }
  }
  return [...new Set(problems)].slice(0, 30);
}

/** More than this share of the first screen different, and the client would notice. */
export const FIRST_SCREEN_TOLERANCE = 0.005;

/** Share of the pixels of the first screen that a visitor would see as different, 0 to 1. */
export async function firstScreenChange(
  browser: Browser,
  before: string,
  after: string,
): Promise<number> {
  const shoot = async (dir: string, width: number, height: number) => {
    const server = await serveDir(dir);
    const context = await browser.newContext({
      viewport: { width, height },
      reducedMotion: "reduce",
    });
    try {
      const page = await context.newPage();
      await page.goto(server.url, { waitUntil: "load" });
      // Photos decode after "load" (decoding="async"): without the wait a slow machine shoots an
      // empty frame and the page would be sent back for nothing. "sync" paints them with the frame.
      await page.evaluate(async () => {
        for (const image of document.images) {
          image.loading = "eager";
          image.decoding = "sync";
        }
        await document.fonts.ready;
        // A hidden photo may never load: fifteen seconds at most.
        await Promise.race([
          Promise.all(
            [...document.images]
              .filter((image) => image.getBoundingClientRect().top < innerHeight)
              .map((image) => image.decode().catch(() => {})),
          ),
          new Promise((resolve) => setTimeout(resolve, 15_000)),
        ]);
      });
      return await pngPixels(await page.screenshot());
    } finally {
      await context.close();
      await server.close();
    }
  };
  const compare = async (width: number, height: number) => {
    const [a, b] = [await shoot(before, width, height), await shoot(after, width, height)];
    let different = 0;
    for (let at = 0; at < a.data.length; at += a.channels) {
      const gap = [0, 1, 2].some(
        (c) => Math.abs((a.data[at + c] ?? 0) - (b.data[at + c] ?? 0)) > 24,
      );
      if (gap) different++;
    }
    return different / (a.width * a.height);
  };
  let worst = 0;
  for (const [width, height] of [
    [390, 700],
    [1280, 800],
  ] as const) {
    let change = await compare(width, height);
    // A real difference is there every time; a photo not painted yet on a busy machine is not. A
    // wrong answer here costs a paid fix, or the look the client chose.
    if (change > FIRST_SCREEN_TOLERANCE) change = Math.min(change, await compare(width, height));
    worst = Math.max(worst, change);
  }
  return worst;
}
