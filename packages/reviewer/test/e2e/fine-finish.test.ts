import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { variants } from "@brotasites/catalog";
import { buildStaticSite } from "@brotasites/generator";
import { templatesRoot } from "@brotasites/templates";
import { afterAll, describe, expect, it } from "vitest";
import { checkInBrowser, FINISH_MIN } from "../../src/index.js";

// E63: with `design.finish: "fine"`, every section variant of the catalog, on the squarest shape
// and with an asymmetric identity, has none of the polish defects a template can cause. What the
// structured data says is checked apart.

const dirs: string[] = [];
afterAll(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

async function build(set: number, fine: boolean, pages: boolean) {
  const work = await mkdtemp(join(tmpdir(), "brotasites-fine-"));
  dirs.push(work);
  const site = join(work, "site");
  await cp(join(templatesRoot, "e2e/fixture-v13"), site, { recursive: true });
  const configPath = join(site, "site-config.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  const { identity } = config.design;
  Object.assign(config.design, { footer: "unified", sections: "rich", titles: "fit" });
  if (fine) config.design.finish = "fine";
  identity.shape = "sharp";
  delete identity.layouts;
  if (!pages) for (const page of config.pages ?? []) page.enabled = false;
  for (const { section } of variants.filter((item) => item.section !== "hero")) {
    const ids = variants.filter((item) => item.section === section).map((item) => item.id);
    identity.sectionVariants[section] = ids[set % ids.length];
  }
  await writeFile(configPath, JSON.stringify(config));
  const dist = join(work, "dist");
  const result = await buildStaticSite(configPath, dist);
  expect(result.ok, result.log).toBe(true);
  return dist;
}

const defects = async (dist: string) => {
  const result = await checkInBrowser(dist, {
    widths: [360, 1280],
    screenshotWidths: [],
    polish: { family: "food" },
  });
  const polish = result.metrics.flatMap((metric) =>
    (metric.polish ?? [])
      .filter((issue) => !issue.check.startsWith("data-"))
      .map((issue) => `${metric.path} ${metric.width}px ${issue.check}@${issue.where}`),
  );
  const low = result.metrics.flatMap((metric) =>
    (metric.sections ?? [])
      .filter((section) => section.score < FINISH_MIN || section.overlap)
      .map((section) => `${metric.path} ${metric.width}px ${section.id}: ${section.score}`),
  );
  return { polish, low };
};

describe("fine finish on the page (E63)", () => {
  it.each([
    { set: 0, pages: false },
    { set: 1, pages: false },
    { set: 2, pages: false },
    { set: 0, pages: true },
  ])(
    "variant set $set, pages $pages: no defect, finish floor kept",
    async ({ set, pages }) => {
      expect(await defects(await build(set, true, pages))).toEqual({ polish: [], low: [] });
    },
    240_000,
  );

  it("draws nothing of it on a config without the marker", async () => {
    const dist = await build(0, false, true);
    const html = await readFile(join(dist, "index.html"), "utf8");
    expect(html).toMatch(/<body[^>]*class="[^"]*titles-fit/);
    expect(html).not.toMatch(/finish-fine|label-short|teaser-intro|photo-rows|tile-\d/);
    expect((await defects(dist)).polish).toContain("/ 360px square-button@page");
  }, 240_000);
});
