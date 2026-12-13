import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildStaticSite } from "@brotasites/generator";
import { heroTextIssues } from "@brotasites/schema/v1.3";
import { templatesRoot } from "@brotasites/templates";
import { afterAll, describe, expect, it } from "vitest";
import { checkInBrowser } from "../../src/index.js";

// E57 PR 3: every hero variant, with and without a photo, draws the compact hero at its longest
// text: the text block under 45% of the hero on the computer, the button on the phone's first
// screen, nothing cut or overflowing, no list, no empty gradient. Without the marker the old
// markup stays.

const variants = [
  "hero-split",
  "hero-poster",
  "hero-fullbleed",
  "hero-arch",
  "hero-bento",
  "hero-collage",
  "hero-feast",
];
const title = "Pão de fermentação natural assado todo dia";
const subtitle =
  "Fornadas desde cedo no Centro, com café coado, bolos de vó e encomendas para festas e aniversários.";

const dirs: string[] = [];
afterAll(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

async function build(
  variant: string,
  photo: boolean,
  compact = true,
  heroTitle = title,
  fontPair?: string,
  district?: string,
) {
  const work = await mkdtemp(join(tmpdir(), "brotasites-compact-hero-"));
  dirs.push(work);
  const site = join(work, "site");
  await cp(join(templatesRoot, "e2e/fixture-v13"), site, { recursive: true });
  const configPath = join(site, "site-config.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  config.design.identity.heroVariant = variant;
  if (compact) config.design.heroText = "compact";
  if (fontPair) config.design.identity.fontPair = fontPair;
  if (district) config.business.address.district = district;
  const hero = config.sections.find((section: { id: string }) => section.id === "hero");
  hero.content.title = heroTitle;
  hero.content.subtitle = subtitle;
  if (!photo) hero.content.image = null;
  await writeFile(configPath, JSON.stringify(config));
  const dist = join(work, "dist");
  const result = await buildStaticSite(configPath, dist);
  expect(result.ok, result.log).toBe(true);
  const html = await readFile(join(dist, "index.html"), "utf8");
  const heroHtml = html.match(/<section[^>]*id="abertura"[\s\S]*?<\/section>/)?.[0] ?? "";
  return { dist, heroHtml };
}

const heroProblems = new Set([
  "hero-text-area",
  "hero-first-screen",
  "overflow",
  "cut-off-text",
  "touch-target",
]);

describe("compact hero build", () => {
  it("uses text at the limits", () => {
    expect(heroTextIssues({ title, subtitle })).toEqual([]);
    expect(subtitle.length).toBeGreaterThan(95);
  });

  for (const variant of variants) {
    for (const photo of [true, false]) {
      it(`${variant} ${photo ? "with" : "without"} a photo`, { timeout: 240_000 }, async () => {
        const { dist, heroHtml } = await build(variant, photo);
        expect(heroHtml).toContain("hero-compact");
        expect(heroHtml).not.toContain("<ul");
        expect(heroHtml).not.toContain("gradient-bg");
        expect(heroHtml.match(/btn-primary/g) ?? []).toHaveLength(1);
        const tags = heroHtml.match(/class="hero-tags[^"]*"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? "";
        expect((tags.match(/<span/g) ?? []).length).toBeLessThanOrEqual(3);
        const result = await checkInBrowser(dist, { widths: [360, 1280] });
        const problems = result.findings.filter(
          (finding) =>
            heroProblems.has(finding.check) &&
            (finding.where === "hero" || finding.check.startsWith("hero-")),
        );
        expect(problems).toEqual([]);
      });
    }
  }

  // A short title is drawn larger (heroTitleCap): it must still leave the image most of the hero.
  for (const variant of ["hero-split", "hero-poster", "hero-fullbleed"]) {
    it(`${variant} with a short title`, { timeout: 240_000 }, async () => {
      const { dist } = await build(variant, false, true, "Pão quentinho todo");
      const result = await checkInBrowser(dist, { widths: [360, 1280] });
      expect(result.findings.filter((finding) => heroProblems.has(finding.check))).toEqual([]);
    });
  }

  // A wide display font (Syne, about 0.84 em per character) once cut "Sobrancelh/as" and wrapped a
  // short title into three tall lines, past 45% (heroTitleCap sizes by the font's width).
  for (const [variant, wide] of [
    ["hero-arch", "Olhar Design de Sobrancelhas"],
    ["hero-split", "Tinta Preta Tattoo"],
    ["hero-poster", "Olhar Design de Sobrancelhas"],
  ] as const) {
    it(`${variant} in a wide display font: "${wide}"`, { timeout: 240_000 }, async () => {
      const { dist } = await build(variant, true, true, wide, "syne-manrope");
      const result = await checkInBrowser(dist, { widths: [360, 1280] });
      expect(result.findings.filter((finding) => heroProblems.has(finding.check))).toEqual([]);
      const desktop = result.metrics.find((metric) => metric.path === "/" && metric.width >= 1024);
      expect(desktop?.heroTextRatio).toBeLessThan(0.45);
    });
  }

  // A long district cannot wrap inside its tag: heroTags gives way to the city.
  it("a long district does not overflow the phone", { timeout: 240_000 }, async () => {
    const district = "Conjunto Habitacional Presidente Juscelino Kubitschek";
    const { dist, heroHtml } = await build("hero-split", true, true, title, undefined, district);
    expect(heroHtml).not.toContain(district);
    const result = await checkInBrowser(dist, { widths: [360] });
    expect(result.findings.filter((finding) => heroProblems.has(finding.check))).toEqual([]);
  });

  it("keeps the old hero without the marker", { timeout: 240_000 }, async () => {
    const { heroHtml } = await build("hero-split", true, false);
    expect(heroHtml).not.toContain("hero-compact");
  });
});
