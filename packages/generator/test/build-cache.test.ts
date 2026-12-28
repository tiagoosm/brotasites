import { cp, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { templatesRoot } from "@brotasites/templates";
import { afterEach, expect, it } from "vitest";
import { buildStaticSite } from "../src/generate.js";

// Sites are built side by side (the 3 directions, the tests). Vite empties its cache folder when
// it finds one of another config, so a folder shared by two builds broke one of them (ENOTEMPTY).

const shared = join(templatesRoot, "node_modules", ".vite", "deps");
const marker = join(shared, "another-build.txt");
const example = resolve(import.meta.dirname, "../../../docs/site-config.example.v13.json");
let outDir = "";

afterEach(async () => {
  await rm(marker, { force: true });
  await rm(outDir, { recursive: true, force: true });
});

it("a build leaves the Vite cache of the other builds alone", async () => {
  outDir = await mkdtemp(join(tmpdir(), "brotasites-cache-"));
  await mkdir(shared, { recursive: true });
  await writeFile(marker, "in use");
  await writeFile(join(shared, "_metadata.json"), JSON.stringify({ configHash: "other" }));
  const build = await buildStaticSite(example, outDir);
  expect(build.ok, build.log).toBe(true);
  expect(await readFile(marker, "utf8").catch(() => "removed")).toBe("in use");
}, 120_000);

// Astro writes an optimized photo into its cache little by little, and a build beside it copied the
// half-written file. The next build of the same site then read that copy as one of its photos.

async function siteFolder() {
  outDir = await mkdtemp(join(tmpdir(), "brotasites-site-"));
  await cp(join(templatesRoot, "e2e/fixture-v13"), outDir, { recursive: true });
  return join(outDir, "site-config.json");
}

it("a build keeps its optimized photos out of the cache other builds use", async () => {
  const configPath = await siteFolder();
  const common = join(templatesRoot, "node_modules", ".astro", "assets");
  const started = Date.now();
  const cache = join(outDir, ".image-cache");
  const build = await buildStaticSite(configPath, join(outDir, "one"), "/", cache);
  expect(build.ok, build.log).toBe(true);
  expect((await readdir(join(cache, "assets"))).length).toBeGreaterThan(0);
  for (const file of await readdir(common).catch(() => []))
    expect((await stat(join(common, file))).mtimeMs, file).toBeLessThan(started);
}, 120_000);

it("a build never reads the pages of an earlier build of the same site as photos", async () => {
  const configPath = await siteFolder();
  await mkdir(join(outDir, "one", "_astro"), { recursive: true });
  await writeFile(join(outDir, "one", "_astro", "photo.Bf88oBqq_Z1vOL38.jpg"), "half");
  const build = await buildStaticSite(configPath, join(outDir, "two"));
  expect(build.ok, build.log).toBe(true);
}, 120_000);
