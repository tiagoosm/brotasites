import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkInBrowser, MAX_BROWSER_PAGES } from "../../src/index.js";

// E56 PR 5a: a 1.3 site has one folder per page. The browser opens every page (up to
// MAX_BROWSER_PAGES), names the page in its findings and keeps screenshots of the home only.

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
    expect(result.screenshots).toHaveLength(1);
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
});
