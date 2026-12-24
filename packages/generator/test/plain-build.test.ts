// E62: a new direction draws no ornament, so no page keeps a place for one.
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, expect, it } from "vitest";
import { buildStaticSite } from "../src/generate.js";

const fixtureDir = fileURLToPath(new URL("../../templates/e2e/fixture-v13/", import.meta.url));
const dirs: string[] = [];

afterAll(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

async function pagesWith(ornamentSet: string): Promise<string> {
  const work = await mkdtemp(join(tmpdir(), "brotasites-plain-"));
  dirs.push(work);
  const site = join(work, "site");
  await cp(fixtureDir, site, { recursive: true });
  const configPath = join(site, "site-config.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  config.design.identity.ornamentSet = ornamentSet;
  delete config.design.identity.ornamentPiece;
  await writeFile(configPath, JSON.stringify(config));
  const outDir = join(work, "out");
  const build = await buildStaticSite(configPath, outDir);
  expect(build.ok, build.log).toBe(true);
  const files = (await readdir(outDir, { recursive: true })).filter((f) => f.endsWith(".html"));
  return (await Promise.all(files.map((f) => readFile(join(outDir, f), "utf8")))).join("\n");
}

const PLACE = /class="[^"]*\b(b-with-ornament|b-ornament|b-ornament-float|ornament)\b/;

it("keeps no place for an ornament when the direction has none", { timeout: 180_000 }, async () => {
  expect(await pagesWith("none")).not.toMatch(PLACE);
});

it("still draws the ornaments of a site approved with them", { timeout: 180_000 }, async () => {
  expect(await pagesWith("organic")).toMatch(PLACE);
});
