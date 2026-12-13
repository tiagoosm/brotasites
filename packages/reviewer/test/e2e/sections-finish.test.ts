import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { variants } from "@brotasites/catalog";
import { buildStaticSite } from "@brotasites/generator";
import { templatesRoot } from "@brotasites/templates";
import { chromium } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkInBrowser, FINISH_MIN } from "../../src/index.js";
import { serveDir } from "../../src/serve.js";

// E57 PR 5, the variant audit: with `design.sections: "rich"`, every section variant of the
// catalog (its 1st, 2nd and 3rd per section), under two personalities, scores at least
// FINISH_MIN on the phone and the computer, with no text running into other text.

const dirs: string[] = [];
let browser: Awaited<ReturnType<typeof chromium.launch>>;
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

interface Options {
  rich?: boolean;
  set?: number;
  personality?: string;
  whatsapp?: boolean;
  /** Keep the fixture's own pages (services and about leave the home for them). */
  pages?: boolean;
  /** A last change to the config before the build. */
  edit?: (config: EditableConfig) => void;
}

interface EditableConfig {
  business: { family: string; category: string };
  design: { identity: { sectionVariants: Record<string, string> } };
  sections: { id: string; content: { items?: { name: string; price?: string }[] } }[];
}

async function build(options: Options = {}) {
  const { rich = true, set = 0, personality, whatsapp = true, pages = false, edit } = options;
  const work = await mkdtemp(join(tmpdir(), "brotasites-sections-"));
  dirs.push(work);
  const site = join(work, "site");
  await cp(join(templatesRoot, "e2e/fixture-v13"), site, { recursive: true });
  const configPath = join(site, "site-config.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  config.design.footer = "rich";
  if (rich) config.design.sections = "rich";
  if (personality) config.design.identity.personality = personality;
  if (!whatsapp) {
    delete config.business.contact.whatsapp;
    config.integrations.whatsappFloatingButton = false;
    for (const section of config.sections) {
      if (section.content?.cta?.action === "whatsapp") section.content.cta.action = "phone";
    }
  }
  delete config.design.identity.layouts;
  // Without own pages every section variant shows on the home page.
  if (!pages) for (const page of config.pages ?? []) page.enabled = false;
  for (const [section, ids] of bySection) {
    config.design.identity.sectionVariants[section] = ids[set % ids.length];
  }
  edit?.(config);
  await writeFile(configPath, JSON.stringify(config));
  const dist = join(work, "dist");
  const result = await buildStaticSite(configPath, dist);
  expect(result.ok, result.log).toBe(true);
  return { dist, variantOf: (id: string) => config.design.identity.sectionVariants[id] ?? id };
}

const combos = [
  ...[0, 1, 2].flatMap((set) =>
    ["elegante", "ousado"].map((personality) => ({ set, personality, pages: false })),
  ),
  // The fixture's own pages: the short sections that link to them and the pages themselves.
  { set: 0, personality: "acolhedor", pages: true },
];

describe("every section variant reaches the finish floor (E57 PR 5)", () => {
  it.each(combos)(
    "variant set $set, $personality, pages $pages",
    async ({ set, personality, pages }) => {
      const { dist, variantOf } = await build({ set, personality, pages });
      const result = await checkInBrowser(dist, {
        browser,
        widths: [360, 1280],
        screenshotWidths: [],
      });
      const low = result.metrics.flatMap((metric) =>
        (metric.sections ?? [])
          .filter((section) => section.score < FINISH_MIN || section.overlap)
          .map(
            (section) =>
              `${metric.path} ${metric.width}px ${section.id} (${variantOf(section.id)}): ${section.score}/5, falta ${section.missing.join(", ") || "-"}${section.overlap ? ", sobreposição" : ""}`,
          ),
      );
      if (low.length > 0) console.log(`set ${set} ${personality}\n${low.join("\n")}`);
      expect(low).toEqual([]);
      expect(result.metrics.some((metric) => (metric.sections ?? []).length > 0)).toBe(true);
    },
    240_000,
  );
});

describe("rich sections in the markup (E57 PR 5)", () => {
  it("marks the body, orders by WhatsApp and puts the closing call on the brand tone", async () => {
    const { dist } = await build();
    const html = await readFile(join(dist, "index.html"), "utf8");
    expect(html).toMatch(/<body[^>]*class="[^"]*sections-rich/);
    expect(html).toMatch(
      /<section[^>]*id="cta-final"[^>]*tone-brand|<section[^>]*tone-brand[^>]*id="cta-final"/,
    );
    // Services offer "Pedir" to WhatsApp with the item's name (component or block).
    expect(html).toMatch(
      /href="https:\/\/wa\.me\/\d+\?text=[^"]*"[^>]*aria-label="Pedir este item: /,
    );
  }, 120_000);

  it("keeps a long price on the phone screen in the menu", async () => {
    const { dist } = await build({
      edit: (config) => {
        config.design.identity.sectionVariants.servicos = "servicos-menu";
        const services = config.sections.find((section) => section.id === "servicos");
        for (const item of services?.content.items ?? []) {
          item.name = "Bolo de chocolate com morango";
          item.price = "R$ 95,00 o quilo";
        }
      },
    });
    const result = await checkInBrowser(dist, { browser, widths: [360], screenshotWidths: [] });
    expect(result.findings.filter((finding) => finding.check === "overflow")).toEqual([]);
  }, 120_000);

  it("puts the poster closing on the base tone, with a matching divider after it", async () => {
    const { dist } = await build({
      edit: (config) => {
        config.design.identity.sectionVariants["cta-final"] = "cta-final-poster";
      },
    });
    const html = await readFile(join(dist, "index.html"), "utf8");
    expect(html).toMatch(/<section[^>]*id="cta-final"[^>]*tone-base/);
    const after = html.slice(html.indexOf('id="cta-final"'));
    const next = after.slice(after.indexOf("<section", 1));
    expect(next).toMatch(/^<section[^>]*>\s*<div class="divider-wrap tone-base/);
  }, 120_000);

  it("gives the block cards depth", async () => {
    const { dist } = await build();
    const server = await serveDir(dist);
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(server.url);
    const shadows = await page.$$eval(".b-cards-card .b-card", (cards) =>
      cards.map((card) => getComputedStyle(card).boxShadow),
    );
    await page.close();
    await server.close();
    expect(shadows.length).toBeGreaterThan(0);
    for (const shadow of shadows) expect(shadow).not.toBe("none");
  }, 120_000);

  it("offers no Pedir on the services of a beauty business", async () => {
    const { dist } = await build({
      edit: (config) => {
        config.business.family = "beauty";
        config.business.category = "salao-beleza";
      },
    });
    const html = await readFile(join(dist, "index.html"), "utf8");
    expect(html).not.toContain("Pedir este item");
  }, 120_000);

  it("shows no order link without WhatsApp", async () => {
    const { dist } = await build({ whatsapp: false });
    const html = await readFile(join(dist, "index.html"), "utf8");
    expect(html).not.toContain("Pedir este item");
  }, 120_000);

  it("keeps the earlier sections without the marker", async () => {
    const { dist } = await build({ rich: false });
    const html = await readFile(join(dist, "index.html"), "utf8");
    expect(html).not.toContain("sections-rich");
    expect(html).not.toContain("Pedir este item");
  }, 120_000);
});
