import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type Content,
  ENTRANCES,
  linksOf,
  readTokens,
  renderPage,
  type Tokens,
} from "@brotasites/freeform";
import { serveDir } from "@brotasites/reviewer";
import { siteConfig13Schema } from "@brotasites/schema/v1.3";
import { type Browser, chromium } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fitTitles } from "../../src/freeform/fit.js";

// E66: every movement in a real browser. It has to happen, and it has to be over.

const tokens = readTokens({
  colors: {
    background: "#FFFBEB",
    surface: "#FEF3C7",
    text: "#1C1917",
    muted: "#57534E",
    primary: "#B45309",
    onPrimary: "#FFFFFF",
    accent: "#78350F",
  },
  fonts: { title: "fraunces", body: "manrope" },
}).tokens as Tokens;
const content = {
  text: { title: "Feito na brasa", line: "Pão quente todos os dias no balcão" },
  items: [1, 2, 3, 4, 5, 6].map((at) => ({ name: `Item ${at}` })),
} as unknown as Content;

const section = (id: string, inside: string) =>
  `<section id="${id}"><div class="tall">${inside}</div></section>`;
const MAIN = [
  '<section id="abertura" class="tall"><h1 data-text="text.title"></h1></section>',
  ...ENTRANCES.map((name) =>
    section(name, `<p id="p-${name}" data-motion="${name}" data-text="text.line"></p>`),
  ),
  section("mascara", '<h2 data-motion="mask" data-text="text.title"></h2>'),
  section("letras", '<h2 data-motion="letters underline" data-text="text.title"></h2>'),
  section("lento", '<p data-motion="rise parallax" data-text="text.line"></p>'),
  section("propria", '<p class="own" data-motion="none" data-text="text.line"></p>'),
  section("palavras", '<h2 data-motion="words" data-text="text.title"></h2>'),
  section("aceso", '<p data-motion="lit" data-text="text.line"></p>'),
  section("traco", '<svg data-motion="draw" viewBox="0 0 90 9"><path d="M0 4h90"/></svg>'),
  section(
    "faixa",
    '<div data-motion="marquee"><span data-each="items" data-text="item.name"></span></div>',
  ),
  // A box of its own holds the last ones: what a scroll of the page would never finish.
  section("caixa", '<div class="box"><p data-each="items" data-text="item.name"></p></div>'),
  '<section id="fim"><ul data-motion="cascade"><li data-each="items" data-text="item.name"></li></ul></section>',
].join("");
const CSS = `.tall{padding:20rem 1rem}h1{font-size:3rem}svg{width:100%;stroke:var(--text)}
@keyframes own{from{opacity:0;rotate:9deg}}
.own{animation:own linear backwards;animation-timeline:view();animation-range:entry 0% entry 18rem}
.box{height:6rem;overflow-y:auto}.box p{height:5rem}`;

let browser: Browser;
let dir: string;

beforeAll(async () => {
  browser = await chromium.launch(
    process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  );
  dir = await mkdtemp(join(tmpdir(), "motion-"));
  const config = siteConfig13Schema.parse(
    JSON.parse(
      await readFile(
        new URL("../../../../docs/site-config.example.v13.json", import.meta.url),
        "utf8",
      ),
    ),
  );
  const page = renderPage(
    { tokens, texts: {}, css: CSS, html: `<main>${MAIN}</main>` },
    { content, links: linksOf(config), title: "Teste" },
  );
  expect(page.problems).toEqual([]);
  await writeFile(join(dir, "index.html"), page.html);
  await writeFile(join(dir, "site.css"), page.css);
  await fitTitles(browser, dir);
});
afterAll(() => browser?.close());

async function open(reducedMotion: "reduce" | "no-preference") {
  const server = await serveDir(dir);
  const context = await browser.newContext({
    reducedMotion,
    viewport: { width: 390, height: 700 },
  });
  const page = await context.newPage();
  await page.goto(server.url);
  return { page, close: () => context.close().then(() => server.close()) };
}

const running = (page: Awaited<ReturnType<typeof open>>["page"]) =>
  page.evaluate(async () => {
    for (let at = 0; at < 2; at++) await new Promise((done) => requestAnimationFrame(done));
    return document
      .getAnimations()
      .filter(
        (item) =>
          !(item.timeline instanceof DocumentTimeline) &&
          (item as CSSAnimation).animationName !== "none" &&
          Number(item.effect?.getComputedTiming().progress ?? 1) < 0.95,
      )
      .map((item) => (item as CSSAnimation).animationName);
  });

describe("the movements in a browser", () => {
  it("plays each one half way into view, and leaves nothing unfinished at the end", async () => {
    const { page, close } = await open("no-preference");
    try {
      for (const [id, name] of [
        ...ENTRANCES.map((item) => [`p-${item}`, `bs-${item}`]),
        ["palavras h2", "bs-word"],
        ["mascara h2", "bs-mask"],
        ["letras h2", "bs-letter"],
        ["letras h2", "bs-underline"],
        ["lento p", "bs-rise"],
        ["lento p", "bs-parallax"],
        ["propria p", "own"],
        ["aceso p", "bs-lit"],
        ["traco svg", "bs-draw"],
      ] as const) {
        await page.evaluate((selector) => {
          const top = document.querySelector(`#${selector}`)?.getBoundingClientRect().top ?? 0;
          scrollTo({ top: scrollY + top - innerHeight + 120, behavior: "instant" });
        }, id);
        expect(await running(page), id).toContain(name);
      }
      await page.evaluate(() =>
        scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }),
      );
      expect(await running(page)).toEqual([]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0);
    } finally {
      await close();
    }
  });

  it("stops only what a box of its own would have kept half way", async () => {
    const { page, close } = await open("no-preference");
    try {
      const stopped = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            "[data-motion]:not(:has([class^=bs-])):not([data-motion=none])",
          ),
        ]
          .filter((item) => getComputedStyle(item).animationName === "none")
          .map((item) => item.closest("section")?.id),
      );
      expect(stopped.length).toBeGreaterThan(0);
      expect([...new Set(stopped)]).toEqual(["caixa"]);
    } finally {
      await close();
    }
  });

  it("shows everything, once and still, to who asked for less motion", async () => {
    const { page, close } = await open("reduce");
    try {
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
      expect(await page.locator("#faixa .bs-run:visible").count()).toBe(1);
      expect(
        await page.evaluate(
          () =>
            [...document.querySelectorAll("[data-move],.bs-w")].filter((item) => {
              const style = getComputedStyle(item);
              return style.opacity !== "1" || style.clipPath !== "none";
            }).length,
        ),
      ).toBe(0);
    } finally {
      await close();
    }
  });
});
