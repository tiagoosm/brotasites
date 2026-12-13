import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkInBrowser, MAX_BROWSER_PAGES } from "../../src/index.js";

// E56 PR 5a: a 1.3 site has one folder per page. The browser opens every page (up to
// MAX_BROWSER_PAGES), names the page in its findings. E56 PR 7: every page is photographed and measured.

const html = (body: string) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Teste</title>
<style>body{margin:0;font:16px/1.5 sans-serif}</style></head>
<body><main><section id="abertura"><h1>Padaria</h1>${body}</section></main></body></html>`;

function site(pages: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "brotasites-multipage-"));
  writeFileSync(join(dir, "index.html"), html("<p>Início</p>"));
  for (const [name, body] of Object.entries(pages)) {
    mkdirSync(join(dir, name));
    writeFileSync(join(dir, name, "index.html"), html(body));
  }
  return dir;
}

const missingAlt = '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="40" height="40">';

describe("multipage sites in the browser", () => {
  it("checks a subpage and names it in the finding", async () => {
    const result = await checkInBrowser(site({ sobre: missingAlt }), {
      widths: [360],
      screenshotWidths: [360],
    });
    const alt = result.findings.filter((finding) => finding.check === "axe:image-alt");
    expect(alt.map((finding) => finding.message)).toEqual([
      expect.stringContaining("(página /sobre/)"),
    ]);
    expect(result.screenshots.map((shot) => shot.path)).toEqual(["/", "/sobre/"]);
  });

  it("photographs and measures every page at every screenshot width", async () => {
    const result = await checkInBrowser(
      site({ sobre: '<p>Sobre</p><a class="btn btn-primary" href="#x">Pedir</a>' }),
      { widths: [360, 1280], screenshotWidths: [360, 1280] },
    );
    expect(result.screenshots.map((shot) => `${shot.path}@${shot.width}`).sort()).toEqual([
      "/@1280",
      "/@360",
      "/sobre/@1280",
      "/sobre/@360",
    ]);
    expect(result.metrics).toHaveLength(4);
    for (const metrics of result.metrics) {
      expect(metrics.h1Px).toBeGreaterThan(metrics.bodyPx);
      expect(metrics.bodyPx).toBe(16);
      expect(metrics.sectionHeights).toHaveLength(1);
      expect(metrics.images).toEqual({ real: 0, total: 0 });
    }
    const sobre = result.metrics.find((m) => m.path === "/sobre/" && m.width === 360);
    expect(sobre?.ctaAboveFold).toBe(true);
    expect(result.metrics.find((m) => m.path === "/" && m.width === 360)?.ctaAboveFold).toBe(false);
  });

  it("stops at the page cap", async () => {
    const names = Array.from({ length: MAX_BROWSER_PAGES + 1 }, (_, i) => `p${i}`);
    const result = await checkInBrowser(
      site(Object.fromEntries(names.map((name) => [name, missingAlt]))),
      { widths: [360], screenshotWidths: [] },
    );
    const alt = result.findings.filter((finding) => finding.check === "axe:image-alt");
    expect(alt).toHaveLength(MAX_BROWSER_PAGES - 1);
  });

  it("measures body text without a long display lead (E57 PR 5)", async () => {
    const lead = `<p style="font-size:42px">${"Cafeteria com cafés especiais. ".repeat(10)}</p>`;
    const result = await checkInBrowser(site({ sobre: `${lead}<p>Pão de queijo e café.</p>` }), {
      widths: [1280],
      screenshotWidths: [],
    });
    const sobre = result.metrics.find((m) => m.path === "/sobre/");
    expect(sobre?.bodyPx).toBe(16);
  });
});
