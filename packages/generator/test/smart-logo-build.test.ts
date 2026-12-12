import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { buildStaticSite } from "../src/generate.js";

// E57 PR 2: a 1.3 site whose direction recorded the logo decision renders the header, the phone
// menu and the footer from it. The fixture's logo is a repo test image, not a client's.
const fixtureDir = fileURLToPath(new URL("../../templates/e2e/fixture-v13/", import.meta.url));

const dirs: string[] = [];

afterAll(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

type Logo = { facts: Record<string, unknown>; header: Record<string, unknown> };

async function buildWith(logo: Logo): Promise<{ html: string; css: string }> {
  const work = await mkdtemp(join(tmpdir(), "brotasites-logo-"));
  dirs.push(work);
  const site = join(work, "site");
  await cp(fixtureDir, site, { recursive: true });
  const configPath = join(site, "site-config.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  config.brand.logo = logo;
  await writeFile(configPath, JSON.stringify(config));
  const outDir = join(work, "out");
  const build = await buildStaticSite(configPath, outDir);
  expect(build.ok, build.log).toBe(true);
  const html = await readFile(join(outDir, "index.html"), "utf8");
  const css = await readFile(join(outDir, "assets", "site.css"), "utf8");
  return { html, css };
}

const base = {
  content: { tone: "dark", color: "#111111" },
  width: 256,
  height: 256,
  lowResolution: false,
};

describe("smart logo build", () => {
  it("puts a wide solid logo on its own header color", { timeout: 180_000 }, async () => {
    const { html, css } = await buildWith({
      facts: {
        ...base,
        background: { kind: "solid", hex: "#000000" },
        content: { tone: "light", color: "#FFFFFF" },
        aspect: 3,
        shape: "wide",
        width: 600,
        height: 200,
      },
      header: {
        background: "#000000",
        text: "#FFFFFF",
        buttonBg: "#B45309",
        buttonFg: "#FFFFFF",
        plate: null,
        source: "logo",
      },
    });
    expect(html).toMatch(/<header[^>]*class="[^"]*logo-header/);
    expect(css).toMatch(/\.site-header\.logo-header\{--bg:#000000/);
    const img = html.match(/<img[^>]*mark-logo-wide[^>]*>/)?.[0] ?? "";
    expect(img).toContain('alt="Padaria do Zé"');
  });

  it("sets a complex logo on a plate", { timeout: 180_000 }, async () => {
    const { html, css } = await buildWith({
      facts: {
        ...base,
        background: { kind: "complex", border: "#888888" },
        aspect: 1,
        shape: "square",
      },
      header: {
        background: "#FFFBEB",
        text: "#111111",
        buttonBg: "#B45309",
        buttonFg: "#FFFFFF",
        plate: { color: "#FFFFFF" },
        source: "site",
      },
    });
    expect(html).toContain('class="mark-plate');
    expect(css).toMatch(/\.mark-plate\{background:#FFFFFF/);
  });
});
