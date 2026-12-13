import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildStaticSite } from "@brotasites/generator";
import { templatesRoot } from "@brotasites/templates";
import { afterAll, describe, expect, it } from "vitest";
import { checkInBrowser } from "../../src/index.js";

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

const footerProblems = new Set(["overflow", "cut-off-text", "touch-target", "contrast"]);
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
  });

  it("keeps a long name inside the phone in the giant style", { timeout: 240_000 }, async () => {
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
