import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { logoHeader } from "@brotasites/catalog";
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
  /** E58 PR 4: the marker value written when `rich` (default the E57 "rich"). */
  marker?: "rich" | "unified";
  /** E58 PR 4: a stored logo decision for the fixture's logo, from these facts. */
  logo?: { background: string; content: string };
  /** A last change to the fixture config before the build. */
  edit?: (config: Record<string, any>) => void;
  personality?: string;
  seed?: string;
  closingCall?: boolean;
  name?: string;
}

async function build(options: Options = {}) {
  const {
    rich = true,
    marker = "rich",
    personality,
    seed,
    closingCall = true,
    name,
    logo,
    edit,
  } = options;
  const work = await mkdtemp(join(tmpdir(), "brotasites-footer-"));
  dirs.push(work);
  const site = join(work, "site");
  await cp(join(templatesRoot, "e2e/fixture-v13"), site, { recursive: true });
  const configPath = join(site, "site-config.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  if (rich) config.design.footer = marker;
  if (logo) {
    const facts = {
      background: { kind: "solid", hex: logo.background },
      content: { tone: "light", color: logo.content },
      aspect: 2,
      width: 400,
      height: 200,
      shape: "regular",
      lowResolution: false,
    } as const;
    const palette = { ...config.design.identity.palette, ...config.design.overrides.colors };
    config.brand.logo = { facts, header: logoHeader(facts, palette) };
  }
  if (personality) config.design.identity.personality = personality;
  if (seed) config.design.seed = seed;
  if (name) config.business.name = name;
  for (const section of config.sections) {
    if (section.id === "cta-final") section.enabled = closingCall;
  }
  edit?.(config);
  await writeFile(configPath, JSON.stringify(config));
  const dist = join(work, "dist");
  const result = await buildStaticSite(configPath, dist);
  expect(result.ok, result.log).toBe(true);
  const html = await readFile(join(dist, "index.html"), "utf8");
  const footer = html.match(/<footer\b[\s\S]*?<\/footer>/)?.[0] ?? "";
  return { dist, footer };
}

// Contrast arrives as axe:color-contrast.
// E58 PR 4: a footer text outside the site's two fonts is "footer-font".
const footerProblems = new Set(["overflow", "cut-off-text", "touch-target", "footer-font"]);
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
        // After images and fonts settle: an earlier scroll can land short of the end.
        await page.goto(server.url, { waitUntil: "load" });
        await page.evaluate(() => document.fonts.ready);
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

// E58 PR 4: configs built from the form now carry `design.footer: "unified"`: the logo header's
// colors when they keep AA, the phone order brand, contact, hours, pages, socials, and one
// spacing scale. Stored "rich" configs keep the E57 layout (the tests above).
describe("unified footer build (E58 PR 4)", () => {
  const navy = { background: "#1B3A5C", content: "#FFFFFF" };

  async function inBrowser<T>(dist: string, width: number, read: () => T | Promise<T>) {
    const server = await serveDir(dist);
    const browser = await chromium.launch({
      ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}),
    });
    try {
      const page = await browser.newPage({ viewport: { width, height: 800 } });
      await page.goto(server.url, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      return await page.evaluate(read);
    } finally {
      await browser.close();
      await server.close();
    }
  }

  for (const { style, personality, seed } of styles) {
    it(`draws the ${style} style in the logo's colors at 360, 768 and 1280 px`, {
      timeout: 300_000,
    }, async () => {
      const { dist, footer } = await build({ marker: "unified", personality, seed, logo: navy });
      expect(footer).toContain("footer-unified");
      expect(footer).toContain("logo-footer");
      expect(footer).not.toContain("mark-tile");
      const result = await checkInBrowser(dist, { widths: [360, 768, 1280] });
      expect(problemsIn(result.findings)).toEqual([]);
      const background = await inBrowser(dist, 1280, () => {
        const el = document.querySelector(".site-footer");
        return el ? getComputedStyle(el).backgroundColor : "";
      });
      expect(background).toBe("rgb(27, 58, 92)");
    });
  }

  it("keeps the inverse tone without a logo", { timeout: 240_000 }, async () => {
    const { dist, footer } = await build({ marker: "unified" });
    expect(footer).toContain("footer-unified");
    expect(footer).not.toContain("logo-footer");
    const result = await checkInBrowser(dist, { widths: [360, 1280] });
    expect(problemsIn(result.findings)).toEqual([]);
  });

  it("stacks brand, contact, hours, pages and socials on the phone", {
    timeout: 240_000,
  }, async () => {
    for (const { personality, seed } of styles) {
      const { dist } = await build({ marker: "unified", personality, seed });
      const order = await inBrowser(dist, 360, () =>
        [...document.querySelectorAll<HTMLElement>("[data-footer-group]")]
          .map((el) => ({ group: el.dataset.footerGroup, top: el.getBoundingClientRect().top }))
          .sort((a, b) => a.top - b.top)
          .map((item) => item.group),
      );
      expect(order, `${personality} ${seed}`).toEqual([
        "brand",
        "contact",
        "hours",
        "pages",
        "social",
      ]);
    }
  });

  it("keeps every footer link clear of the WhatsApp button", { timeout: 240_000 }, async () => {
    const { dist } = await build({ marker: "unified", logo: navy });
    for (const width of [360, 768, 1280]) {
      const overlaps = await inBrowser(dist, width, () => {
        window.scrollTo(0, document.body.scrollHeight);
        const float = document.querySelector(".whatsapp-float")?.getBoundingClientRect();
        if (!float) return ["no float"];
        return [...document.querySelectorAll(".site-footer a")]
          .filter((link) => {
            const rect = link.getBoundingClientRect();
            const x = Math.min(rect.right, float.right) - Math.max(rect.left, float.left);
            const y = Math.min(rect.bottom, float.bottom) - Math.max(rect.top, float.top);
            return x > 0 && y > 0;
          })
          .map((link) => (link.textContent ?? "").trim());
      });
      expect(overlaps, `${width} px`).toEqual([]);
    }
  });

  // Review of PR 4: the computer grid must not keep an empty row (no socials) or an empty
  // column (a one-page site has no pages column, a site may have no hours).
  it("leaves no empty row or column on the computer when groups are missing", {
    timeout: 300_000,
  }, async () => {
    const cases: [string, (config: Record<string, any>) => void][] = [
      [
        "no socials",
        (config) => {
          config.business.social = {};
        },
      ],
      [
        "one page",
        (config) => {
          for (const page of config.pages) page.enabled = false;
        },
      ],
      [
        "no hours",
        (config) => {
          for (const section of config.sections) {
            if (section.id === "contato") section.content.showHours = false;
          }
        },
      ],
    ];
    for (const [label, edit] of cases) {
      const { dist } = await build({
        marker: "unified",
        personality: "acolhedor",
        seed: "padaria-do-ze|footer-2",
        edit,
      });
      const gaps = await inBrowser(dist, 1280, () => {
        const main = document.querySelector(".footer-main");
        if (!main) return null;
        const box = main.getBoundingClientRect();
        const style = getComputedStyle(main);
        const groups = [...main.querySelectorAll("[data-footer-group]")].map((el) =>
          el.getBoundingClientRect(),
        );
        return {
          bottom:
            box.bottom -
            Number.parseFloat(style.paddingBottom) -
            Math.max(...groups.map((r) => r.bottom)),
          right:
            box.right -
            Number.parseFloat(style.paddingRight) -
            Math.max(...groups.map((r) => r.right)),
        };
      });
      expect(gaps, label).not.toBeNull();
      // Content-sized groups (pages) may end before the track: allow a track's slack, not a gap.
      expect(gaps?.bottom ?? 99, label).toBeLessThan(2);
      expect(gaps?.right ?? 999, label).toBeLessThan(160);
    }
  });
});
