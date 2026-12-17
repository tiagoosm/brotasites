import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildStaticSite } from "@brotasites/generator";
import { nameHeroIssues, withNameHero } from "@brotasites/schema/v1.3";
import { templatesRoot } from "@brotasites/templates";
import { afterAll, describe, expect, it } from "vitest";
import { checkInBrowser } from "../../src/index.js";

// E58 PR 2: every hero variant draws the name hero: the business name exact, one line of the
// client's facts and the button. The text block stays under 40% of the hero on the computer,
// the button on the phone's first screen, nothing else in the text block.

const variants = [
  "hero-split",
  "hero-poster",
  "hero-fullbleed",
  "hero-arch",
  "hero-bento",
  "hero-collage",
  "hero-feast",
];
const longName = "Centro de Treinamento e Artes Marciais Guerreiros do Vale";

const dirs: string[] = [];
afterAll(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

interface Business {
  name: string;
  services: string[];
  categoryLabel?: string;
}

async function buildNameHero(variant: string, photo: boolean, business: Business) {
  const work = await mkdtemp(join(tmpdir(), "brotasites-name-hero-"));
  dirs.push(work);
  const site = join(work, "site");
  await cp(join(templatesRoot, "e2e/fixture-v13"), site, { recursive: true });
  const configPath = join(site, "site-config.json");
  let config = JSON.parse(await readFile(configPath, "utf8"));
  config.design.identity.heroVariant = variant;
  config.business.name = business.name;
  if (business.categoryLabel) config.business.categoryLabel = business.categoryLabel;
  const services = config.sections.find((section: { id: string }) => section.id === "servicos");
  services.enabled = business.services.length > 0;
  services.content.items = business.services.map((name) => ({ name }));
  if (business.services.length === 0) services.content.items = [{ name: "Pão" }];
  const hero = config.sections.find((section: { id: string }) => section.id === "hero");
  if (!photo) hero.content.image = null;
  config = withNameHero(config);
  expect(nameHeroIssues(config)).toEqual([]);
  await writeFile(configPath, JSON.stringify(config));
  const dist = join(work, "dist");
  const result = await buildStaticSite(configPath, dist);
  expect(result.ok, result.log).toBe(true);
  const html = await readFile(join(dist, "index.html"), "utf8");
  const heroHtml = html.match(/<section[^>]*id="abertura"[\s\S]*?<\/section>/)?.[0] ?? "";
  return { dist, heroHtml, config };
}

const heroProblems = new Set([
  "hero-text-area",
  "hero-first-screen",
  "hero-extra-text",
  "overflow",
  "cut-off-text",
  "touch-target",
]);

describe("name hero build", () => {
  for (const variant of variants) {
    for (const photo of [true, false]) {
      it(`${variant} ${photo ? "with" : "without"} a photo`, { timeout: 240_000 }, async () => {
        const { dist, heroHtml } = await buildNameHero(variant, photo, {
          name: longName,
          services: ["Muay Thai", "Jiu-jitsu", "Boxe"],
        });
        expect(heroHtml).toContain('data-hero-text="name"');
        expect(heroHtml).toContain(longName);
        expect(heroHtml).toContain("Muay Thai, Jiu-jitsu e Boxe");
        expect(heroHtml).not.toContain("hero-tags");
        expect(heroHtml.match(/btn-primary/g) ?? []).toHaveLength(1);
        const result = await checkInBrowser(dist, { widths: [360, 1280] });
        const problems = result.findings.filter(
          (finding) =>
            heroProblems.has(finding.check) &&
            (finding.where === "hero" || finding.check.startsWith("hero-")),
        );
        expect(problems).toEqual([]);
        const desktop = result.metrics.find(
          (metric) => metric.path === "/" && metric.width >= 1024,
        );
        expect(desktop?.heroTextRatio).toBeLessThan(0.4);
      });
    }
  }
});

// The owner's five businesses, each in its own hero layout. NAME_HERO_SHOTS=<dir> saves the home
// at 360 and 1280 px for a person to look at.
const businesses: [string, string, Business][] = [
  [
    "hero-split",
    "barbearia",
    { name: "Barbearia Navalha de Ouro", services: ["Corte", "Barba", "Pigmentação"] },
  ],
  [
    "hero-poster",
    "academia",
    { name: "Soldiers Muay Thai", services: ["Muay Thai", "Boxe", "Funcional"] },
  ],
  ["hero-feast", "padaria", { name: "Padaria do Zé", services: [], categoryLabel: "Padaria" }],
  [
    "hero-fullbleed",
    "clinica",
    { name: "Clínica Sorriso Leve", services: ["Clareamento", "Implante dentário", "Ortodontia"] },
  ],
  [
    "hero-arch",
    "salao",
    { name: "Studio Ana Lima Beleza", services: ["Corte feminino", "Escova", "Coloração"] },
  ],
];

describe("name hero for the five businesses", () => {
  for (const [variant, label, business] of businesses) {
    it(`${label} (${variant})`, { timeout: 240_000 }, async () => {
      const { dist, heroHtml } = await buildNameHero(variant, true, business);
      expect(heroHtml).toContain(business.name);
      const result = await checkInBrowser(dist, { widths: [360, 1280] });
      expect(result.findings.filter((finding) => heroProblems.has(finding.check))).toEqual([]);
      const shots = process.env.NAME_HERO_SHOTS;
      if (shots) {
        for (const shot of result.screenshots.filter((item) => item.path === "/")) {
          await writeFile(join(shots, `${label}-${shot.width}.png`), shot.png);
        }
      }
    });
  }
});
