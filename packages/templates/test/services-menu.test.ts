import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSiteConfig } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";

// The menu board (servicos-menu) is offered to food and beauty: only food has a "Cardápio".

const root = fileURLToPath(new URL("..", import.meta.url));
const fixture = join(root, "e2e/fixture-v12");

/** The built home page of the fixture as another business, with the menu board on. */
function buildMenu(family: string, category: string): string {
  const config = JSON.parse(readFileSync(join(fixture, "site-config.json"), "utf8"));
  config.business.family = family;
  config.business.category = category;
  config.design.identity.sectionVariants.servicos = "servicos-menu";
  const parsed = parseSiteConfig(config);
  if (!parsed.success) throw new Error(`The ${family} config is invalid`);

  const dir = mkdtempSync(join(tmpdir(), "brotasites-menu-"));
  // Its own scratch directory inside the package, for the reason given in xss.test.ts.
  mkdirSync(join(root, ".builds"), { recursive: true });
  const scratch = mkdtempSync(join(root, ".builds", "menu-"));
  try {
    writeFileSync(join(dir, "site-config.json"), JSON.stringify(config));
    cpSync(join(fixture, "assets"), join(dir, "assets"), { recursive: true });
    const astro = join(root, "node_modules/astro/bin/astro.mjs");
    const args = [astro, "build", "--root", root, "--outDir", join(dir, "dist")];
    const build = spawnSync(process.execPath, args, {
      cwd: scratch,
      env: {
        ...process.env,
        BROTASITES_CONFIG: join(dir, "site-config.json"),
        ASTRO_TELEMETRY_DISABLED: "1",
      },
      encoding: "utf8",
    });
    if (build.status !== 0) throw new Error(`${build.stdout}\n${build.stderr}`);
    return readFileSync(join(dir, "dist/index.html"), "utf8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** The tag above the title of the services section. */
const servicesTag = (html: string) =>
  html.match(/<section id="servicos"[\s\S]*?<p class="label"[^>]*>([^<]*)<\/p>/)?.[1];

describe("the menu board's tag", () => {
  it("says Cardápio for food", () => {
    const html = buildMenu("food", "padaria");
    expect(html).toContain('class="menu-item');
    expect(servicesTag(html)).toBe("Cardápio");
  });

  it("never says Cardápio for beauty", () => {
    const html = buildMenu("beauty", "barbearia");
    expect(html).toContain('class="menu-item');
    expect(html).not.toContain("Cardápio");
    expect(servicesTag(html)).toBe("O que fazemos");
  });
});
