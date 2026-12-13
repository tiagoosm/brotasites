import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildStaticSite } from "@brotasites/generator";
import { templatesRoot } from "@brotasites/templates";
import { chromium } from "@playwright/test";
import { afterAll, describe, expect, it } from "vitest";
import { checkInBrowser } from "../../src/index.js";
import { serveDir } from "../../src/serve.js";

// E57 PR 4: the rich footer (`design.footer: "rich"`) in its four styles, on the phone and the
// computer: nothing overflows or is cut, every link is a 44 px target, the text keeps AA, the
// social icons have names; the call band only without a closing call; the old footer without
// the marker. Personality and seed pairs pick each style (footerStyle in the templates).

const styles = [
  { style: "centered", personality: "elegante", seed: "padaria-do-ze|footer-2" },
  { style: "columns", personality: "acolhedor", seed: "padaria-do-ze|footer-2" },
  { style: "compact", personality: "acolhedor", seed: "padaria-do-ze|footer-0" },
  { style: "giant", personality: "ousado", seed: "padaria-do-ze|footer-2" },
] as const;

const dirs: string[] = [];
afterAll(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

interface Options {
  rich?: boolean;
  personality?: string;
  seed?: string;
  closingCall?: boolean;
  name?: string;
}

async function build(options: Options = {}) {
  const { rich = true, personality, seed, closingCall = true, name } = options;
  const work = await mkdtemp(join(tmpdir(), "brotasites-footer-"));
  dirs.push(work);
  const site = join(work, "site");
  await cp(join(templatesRoot, "e2e/fixture-v13"), site, { recursive: true });
  const configPath = join(site, "site-config.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  if (rich) config.design.footer = "rich";
  if (personality) config.design.identity.personality = personality;
  if (seed) config.design.seed = seed;
  if (name) config.business.name = name;
  for (const section of config.sections) {
    if (section.id === "cta-final") section.enabled = closingCall;
  }
  await writeFile(configPath, JSON.stringify(config));
  const dist = join(work, "dist");
  const result = await buildStaticSite(configPath, dist);
  expect(result.ok, result.log).toBe(true);
  const html = await readFile(join(dist, "index.html"), "utf8");
  const footer = html.match(/<footer\b[\s\S]*?<\/footer>/)?.[0] ?? "";
  return { dist, footer };
}

// Contrast arrives as axe:color-contrast.
const footerProblems = new Set(["overflow", "cut-off-text", "touch-target"]);
// The fixture is clean without the footer, so any such finding on these pages is the footer's.
const problemsIn = (findings: { check: string }[]) =>
  findings.filter(
    (finding) => footerProblems.has(finding.check) || finding.check.startsWith("axe:"),
  );

describe("rich footer build", () => {
  for (const { style, personality, seed } of styles) {
    it(`draws the ${style} style`, { timeout: 240_000 }, async () => {
      const { dist, footer } = await build({ personality, seed });
      expect(footer).toContain("footer-rich");
      expect(footer).toContain(`data-footer-style="${style}"`);
      expect(footer).toContain('aria-label="Instagram de Padaria do Zé"');
      expect(footer).toContain('aria-label="Mapa do site"');
      expect(footer).toContain("Como chegar");
      const result = await checkInBrowser(dist, { widths: [360, 1280] });
      expect(problemsIn(result.findings)).toEqual([]);
    });
  }

  it("adds the call band only without a closing call", { timeout: 240_000 }, async () => {
    const withCall = await build();
    expect(withCall.footer).not.toContain("footer-band");
    const without = await build({ closingCall: false });
    expect(without.footer).toContain("footer-band");
    expect(without.footer).toContain("Vamos conversar?");
    const subpage = await readFile(join(without.dist, "cardapio/index.html"), "utf8");
    expect(subpage).toContain("footer-band");
    const result = await checkInBrowser(without.dist, { widths: [360, 1280] });
    expect(problemsIn(result.findings)).toEqual([]);
  });

  // The floating WhatsApp button is fixed at the bottom right: at the end of the page it must not
  // sit over "Voltar ao topo" at any width.
  it("keeps the back-to-top link clear of the WhatsApp button", { timeout: 240_000 }, async () => {
    const { dist } = await build({ personality: "acolhedor", seed: "padaria-do-ze|footer-2" });
    const server = await serveDir(dist);
    const browser = await chromium.launch({
      ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}),
    });
    try {
      for (const width of [360, 768, 1024, 1280]) {
        const page = await browser.newPage({ viewport: { width, height: 800 } });
        await page.goto(server.url, { waitUntil: "domcontentloaded" });
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        const overlap = await page.evaluate(() => {
          const top = document.querySelector(".footer-top")?.getBoundingClientRect();
          const float = document.querySelector(".whatsapp-float")?.getBoundingClientRect();
          if (!top || !float) return null;
          const x = Math.min(top.right, float.right) - Math.max(top.left, float.left);
          const y = Math.min(top.bottom, float.bottom) - Math.max(top.top, float.top);
          return x > 0 && y > 0;
        });
        expect(overlap, `${width} px`).toBe(false);
        await page.close();
      }
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("wraps a long name on the phone in the giant style (the giant name is an ornament)", {
    timeout: 240_000,
  }, async () => {
    const name = "Panificadora e Confeitaria Artesanal Irmãos Zé";
    const { dist, footer } = await build({
      personality: "ousado",
      seed: "padaria-do-ze|footer-2",
      name,
    });
    expect(footer).toContain('data-footer-style="giant"');
    const result = await checkInBrowser(dist, { widths: [360] });
    expect(result.findings.filter((finding) => finding.check === "overflow")).toEqual([]);
  });

  it("keeps the old footer without the marker", { timeout: 240_000 }, async () => {
    const { footer } = await build({ rich: false });
    expect(footer).toContain("site-footer");
    expect(footer).not.toContain("footer-rich");
  });
});
