import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildStaticSite, SYNTHETIC_PHOTOS, syntheticPhoto } from "@brotasites/generator";
import { templatesRoot } from "@brotasites/templates";
import { type Browser, chromium } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkInBrowser, serveDir } from "../../src/index.js";

// E59 PR 4: photos on items. Frames share one shape with and without a photo, names line up along
// a row, nothing leaves the screen and axe finds nothing, in the three service arrangements and
// the pages with items. ITEM_SHOTS=<dir> saves the pages for a person to look at.

let browser: Browser;
const dirs: string[] = [];
beforeAll(async () => {
  browser = await chromium.launch(
    process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  );
});
afterAll(async () => {
  await browser.close();
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const names = SYNTHETIC_PHOTOS;

async function build(variant: string, rich: boolean) {
  const work = await mkdtemp(join(tmpdir(), "brotasites-items-"));
  dirs.push(work);
  const site = join(work, "site");
  await cp(join(templatesRoot, "e2e/fixture-v13"), site, { recursive: true });
  const configPath = join(site, "site-config.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  const images = await Promise.all(
    names.map(async (name, n) => {
      await writeFile(join(site, "assets", `${id(n)}.jpg`), await syntheticPhoto(name));
      return { assetId: id(n), alt: `Foto ${n + 1}` };
    }),
  );
  config.design.footer = "rich";
  if (rich) config.design.sections = "rich";
  delete config.design.identity.layouts;
  config.design.identity.sectionVariants.servicos = variant;
  const items = [
    { name: "Pão francês", price: "R$ 1,20", description: "Assado de hora em hora." },
    { name: "Bolo de cenoura com cobertura de chocolate", price: "R$ 45,00" },
    { name: "Café coado", description: "Grãos da serra, moídos na hora, em xícara ou garrafa." },
    { name: "Torta salgada", price: "Sob consulta" },
    { name: "Sonho" },
  ].map((item, n) => (n % 2 === 0 ? { ...item, image: images[n] } : item));
  const services = config.sections.find((section: { id: string }) => section.id === "servicos");
  services.enabled = true;
  services.content.items = items;
  const person = (name: string, n?: number) => ({
    name,
    role: "Atendimento",
    ...(n === undefined ? {} : { image: images[n] }),
  });
  config.pages = [
    { id: "cardapio", enabled: true, content: { title: "Cardápio", items } },
    {
      id: "equipe",
      enabled: true,
      content: { title: "Equipe", members: [person("Ana", 1), person("Beto"), person("Caio", 3)] },
    },
  ];
  await writeFile(configPath, JSON.stringify(config));
  const dist = join(work, "dist");
  const result = await buildStaticSite(configPath, dist);
  expect(result.ok, result.log).toBe(true);
  return dist;
}

describe("item photos on the built site (E59)", () => {
  it.each([
    ["servicos-cards", true],
    ["servicos-list", true],
    ["servicos-menu", false],
  ])(
    "%s",
    async (variant, rich) => {
      const dist = await build(variant, rich);
      const result = await checkInBrowser(dist, {
        browser,
        widths: [360, 1280],
        screenshotWidths: [],
      });
      expect(result.findings).toEqual([]);

      const server = await serveDir(dist);
      const page = await browser.newPage();
      try {
        for (const width of [360, 1280]) {
          await page.setViewportSize({ width, height: 900 });
          await page.emulateMedia({ reducedMotion: "reduce" });
          await page.goto(server.url, { waitUntil: "load" });
          // A short page is a part of the home page (docs/schema-1.3.md).
          for (const section of ["servicos", "cardapio", "equipe"]) {
            const frames = await page.locator(`#${section} .item-frame`).evaluateAll((list) =>
              list
                .filter((frame) => frame.checkVisibility())
                .map((frame) => {
                  const box = frame.getBoundingClientRect();
                  const name = frame.parentElement?.querySelector("h3")?.getBoundingClientRect();
                  return {
                    ratio: box.width / box.height,
                    top: Math.round(box.top),
                    name: Math.round(name?.top ?? 0),
                  };
                }),
            );
            expect(frames.length, `${section} ${width}`).toBeGreaterThan(1);
            for (const frame of frames) expect(frame.ratio).toBeCloseTo(4 / 3, 1);
            // Cards of a row: the names stand on the same line, with and without a photo.
            if (section !== "servicos")
              for (const a of frames)
                for (const b of frames) if (a.top === b.top) expect(a.name).toBe(b.name);
            const dir = process.env.ITEM_SHOTS;
            if (dir) {
              await mkdir(dir, { recursive: true });
              await page.addStyleTag({
                content: "header, [class*=float] { visibility: hidden !important }",
              });
              await page
                .locator(`#${section}`)
                .screenshot({ path: join(dir, `${variant}-${section}-${width}.png`) });
            }
          }
        }
      } finally {
        await page.close();
        await server.close();
      }
    },
    240_000,
  );
});
