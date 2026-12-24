import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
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
