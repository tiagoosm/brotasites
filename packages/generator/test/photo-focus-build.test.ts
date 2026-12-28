import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { templatesRoot } from "@brotasites/templates";
import { afterEach, expect, it } from "vitest";
import { buildStaticSite } from "../src/generate.js";

// E64: the job measures where the subject is (photo-focus.json) and the crop keeps it in the
// frame, by classes only (the sites' CSP allows no inline style).

let dir = "";
afterEach(() => rm(dir, { recursive: true, force: true }));

it("crops around the subject the job measured, and only in those photos", async () => {
  dir = await mkdtemp(join(tmpdir(), "brotasites-focus-"));
  await cp(join(templatesRoot, "e2e/fixture-v13"), dir, { recursive: true });
  const measured = "1e4b7c2d-8a3f-4c6e-9b1d-5f2a8e7c3d10";
  await writeFile(
    join(dir, "assets/photo-focus.json"),
    JSON.stringify({ [measured]: { x: 12, y: 52 } }),
  );
  const out = join(dir, "dist");
  const build = await buildStaticSite(join(dir, "site-config.json"), out);
  expect(build.ok, build.log).toBe(true);
  const html = await readFile(join(out, "index.html"), "utf8");
  const classes = [...html.matchAll(/<figure class="([^"]*\bsubject\b[^"]*)"/g)].map((m) => m[1]);
  expect(classes.length).toBeGreaterThan(0);
  for (const list of classes) {
    expect(list).toContain("subject-x-25");
    expect(list).not.toContain("subject-y");
  }
}, 60_000);
