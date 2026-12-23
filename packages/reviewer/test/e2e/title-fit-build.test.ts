import { cp, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  fontFaceCss,
  fontPairs,
  fontsDir,
  headingWidthEm,
  variants,
  wordWidthUnits,
} from "@brotasites/catalog";
import { buildStaticSite } from "@brotasites/generator";
import { templatesRoot } from "@brotasites/templates";
import { type Browser, chromium } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { KEEP_NAMES_SHIM } from "../../src/index.js";
import { serveDir } from "../../src/serve.js";

// E60: with `design.titles: "fit"`, a section or card title is drawn smaller until its longest
// word fits its column, in the widest heading font of the catalog and the largest type scale, on
// the phone and the computer. A stored config without the marker keeps the size it had.

const widest = fontPairs.reduce((a, b) =>
  headingWidthEm(b.heading) > headingWidthEm(a.heading) ? b : a,
);
// "Quem" and "Comum" are far wider than the font's mean character; the others are long.
const sectionTitles = ["Quem somos", "Serviços", "Vamos conversar?", "Acompanhamento comum"];
const cardTitles = ["Tatuagem fineline", "Micropigmentação", "BLACKWORK", "MMA e Muay Thai"];

const dirs: string[] = [];
let browser: Browser;
beforeAll(async () => {
  const executablePath = process.env.PW_CHROMIUM;
  browser = await chromium.launch({
    args: ["--disable-dev-shm-usage"],
    ...(executablePath ? { executablePath } : {}),
  });
});
afterAll(async () => {
  await browser?.close();
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

const bySection = new Map<string, string[]>();
for (const variant of variants) {
  if (variant.section === "hero") continue;
  bySection.set(variant.section, [...(bySection.get(variant.section) ?? []), variant.id]);
}
const sets = Math.max(...[...bySection.values()].map((ids) => ids.length));

async function build({ fit = true, set = 0, pages = false, photos = false } = {}) {
  const work = await mkdtemp(join(tmpdir(), "brotasites-title-fit-"));
  dirs.push(work);
  const site = join(work, "site");
  await cp(join(templatesRoot, "e2e/fixture-v13"), site, { recursive: true });
  const configPath = join(site, "site-config.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  const { design } = config;
  Object.assign(design, { footer: "unified", sections: "rich" });
  if (fit) design.titles = "fit";
  Object.assign(design.identity, {
    personality: "ousado",
    fontPair: widest.id,
    typeScale: "punchy",
  });
  delete design.overrides.fontPair;
  delete design.identity.layouts;
  for (const [section, ids] of bySection) {
    design.identity.sectionVariants[section] = ids[set % ids.length];
  }
  if (!pages) for (const page of config.pages) page.enabled = false;
  // The bakery's own page lists its dishes as cards.
  const menu = config.pages.find((page: { id: string }) => page.id === "cardapio");
  menu?.content.items?.forEach((item: { name: string }, at: number) => {
    item.name = cardTitles[at % cardTitles.length] as string;
  });
  const photo = config.sections.find((section: { id: string }) => section.id === "galeria").content
    .images[0];
  let index = 0;
  for (const section of config.sections) {
    if (section.id === "hero") continue;
    section.enabled = true;
    section.content.title = sectionTitles[index++ % sectionTitles.length];
    const items = section.content.items ?? section.content.steps ?? [];
    items.forEach((item: { name?: string; title?: string; image?: unknown }, at: number) => {
      const title = cardTitles[at % cardTitles.length];
      // A testimonial's name is a person, not a card title.
      if (section.id === "servicos") {
        item.name = title;
        // E59: a photo beside the name leaves it a narrower column.
        if (photos && at % 2 === 0) item.image = photo;
      } else if (item.title) item.title = title;
    });
  }
  await writeFile(configPath, JSON.stringify(config));
  const dist = join(work, "dist");
  const result = await buildStaticSite(configPath, dist);
  expect(result.ok, result.log).toBe(true);
  const paths = (await readdir(dist, { recursive: true }))
    .filter((file) => /(^|\/)index\.html$/.test(file))
    .map((file) => `/${file.replace(/index\.html$/, "")}`);
  expect(paths.length > 1).toBe(pages);
  return { dist, paths };
}

interface Title {
  where: string;
  text: string;
  /** Words on more than one line, or past the title's own box. */
  broken: string[];
  size: number;
  /** The size the type scale asks for (the heading's own). */
  asked: number;
}

/** Every heading of the main content but the hero's, as drawn. */
async function titlesOf(dist: string, path: string, width: number): Promise<Title[]> {
  const server = await serveDir(dist);
  const context = await browser.newContext({
    viewport: { width, height: 800 },
    reducedMotion: "reduce",
  });
  try {
    await context.addInitScript(KEEP_NAMES_SHIM);
    const page = await context.newPage();
    const response = await page.goto(new URL(path, server.url).href, { waitUntil: "load" });
    expect(response?.status(), path).toBe(200);
    await page.evaluate(() => document.fonts.ready);
    return await page.evaluate(() =>
      [...document.querySelectorAll("main :is(h1, h2, h3)")]
        .filter((title) => !title.closest("#abertura") && !title.classList.contains("sr-only"))
        .map((title) => {
          const text = title.querySelector(".title-fit")?.firstChild ?? title.firstChild;
          const box = title.getBoundingClientRect();
          const broken: string[] = [];
          for (const match of (text?.textContent ?? "").matchAll(/[^\s-]+/g)) {
            const range = document.createRange();
            range.setStart(text as Node, match.index);
            range.setEnd(text as Node, match.index + match[0].length);
            const rects = [...range.getClientRects()];
            const lines = new Set(rects.map((rect) => Math.round(rect.top)));
            if (lines.size !== 1 || rects.some((rect) => rect.right > box.right + 1)) {
              broken.push(match[0]);
            }
          }
          return {
            where: `${title.closest("section")?.id} .${title.className}`,
            text: text?.textContent ?? "",
            broken,
            size: Number.parseFloat(getComputedStyle(text?.parentElement as Element).fontSize),
            asked: Number.parseFloat(getComputedStyle(title).fontSize),
          };
        }),
    );
  } finally {
    await context.close();
    await server.close();
  }
}

describe("titles in the widest heading font (E60)", () => {
  const combos = [
    ...Array.from({ length: sets }, (_, set) => ({ set, pages: false, photos: false })),
    ...Array.from({ length: sets }, (_, set) => ({ set, pages: false, photos: true })),
    { set: 0, pages: true, photos: false },
  ];
  it.each(combos)(
    "never breaks a word: variant set $set, pages $pages, photos $photos",
    async (options) => {
      const { dist, paths } = await build(options);
      if (options.photos) {
        expect(await readFile(join(dist, "index.html"), "utf8")).toContain("item-frame");
      }
      for (const path of paths) {
        for (const width of [360, 1280]) {
          const titles = await titlesOf(dist, path, width);
          expect(titles.length).toBeGreaterThan(0);
          expect(
            titles.filter((title) => title.broken.length > 0),
            `${path} at ${width}px`,
          ).toEqual([]);
          // Smaller, never unreadable: 11 px is a 16-letter word in a third of the row.
          expect(
            titles.filter((title) => title.size < 11),
            `${path} at ${width}px`,
          ).toEqual([]);
        }
      }
    },
  );

  it("leaves a stored config without the marker at the size it had", async () => {
    const { dist, paths } = await build({ fit: false });
    expect(await readFile(join(dist, "index.html"), "utf8")).not.toContain("titles-fit");
    for (const width of [360, 1280]) {
      const titles = await titlesOf(dist, paths[0] as string, width);
      expect(titles.filter((title) => title.size !== title.asked)).toEqual([]);
      // The case is a real one: at the size asked for, words do break.
      expect(titles.some((title) => title.broken.length > 0)).toBe(true);
    }
  });
});

describe("word width estimate (E60)", () => {
  it("is never under the drawn width, in every heading font", async () => {
    const page = await browser.newPage();
    try {
      const words = [
        ..."Quem somos Serviços conversar? Tatuagem Blackwork BLACKWORK Mamografia Mommy Comum MMA".split(
          " ",
        ),
        ..."COMO MASSAGEM AQUAGYM GEOMÉTRICA Micropigmentação Endereço Horário Dúvidas WhatsApp".split(
          " ",
        ),
        ..."JIU JITSU Corte Fotos Ilimitada fio 24h 100% R$49,90 (novo) “Você” Pão & Cia. 1ª nº".split(
          " ",
        ),
      ];
      const short: string[] = [];
      for (const pair of fontPairs) {
        const { css, name } = await inlineFont(pair);
        const widths = await page.evaluate(
          async ({ css, font, words }) => {
            const style = document.createElement("style");
            style.textContent = css;
            document.head.replaceChildren(style);
            await document.fonts.load(font, words.join(""));
            const context = document.createElement("canvas").getContext("2d");
            if (!context || !document.fonts.check(font)) throw new Error(`No font: ${font}`);
            context.font = font;
            return words.map((word) => context.measureText(word).width / 100);
          },
          { css, font: `${pair.headingWeight} 100px "${name}"`, words },
        );
        words.forEach((word, index) => {
          const estimate = wordWidthUnits(word) * headingWidthEm(pair.heading);
          if (estimate < (widths[index] as number)) short.push(`${pair.id}: ${word}`);
        });
      }
      expect(short).toEqual([]);
    } finally {
      await page.close();
    }
  });
});

/** The pair's heading @font-face with its file inline, so a blank page can load it. */
async function inlineFont(pair: (typeof fontPairs)[number]) {
  const only = { ...pair, body: pair.heading, label: pair.heading };
  let css = fontFaceCss(only, "");
  const files = [...css.matchAll(/url\("([^"]+)"\)/g)].map((match) => match[1] as string);
  for (const file of files) {
    const data = (await readFile(join(fontsDir, file))).toString("base64");
    css = css.replace(`url("${file}")`, `url("data:font/woff2;base64,${data}")`);
  }
  return { css, name: css.match(/font-family:"([^"]+)"/)?.[1] ?? "" };
}
