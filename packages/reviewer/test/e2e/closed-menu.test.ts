import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkInBrowser } from "../../src/index.js";

// E56: the phone menu of a multipage site is a closed <details>. Chromium still gives its links a
// box, but nobody can touch them until it opens: the touch target check skips them.

function page(open: boolean): string {
  const dir = mkdtempSync(join(tmpdir(), "brotasites-closed-menu-"));
  writeFileSync(
    join(dir, "index.html"),
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Teste</title>
<style>body{margin:0;font:16px/1.5 sans-serif} summary{display:grid;place-items:center;width:44px;height:44px} a{display:inline-flex;min-height:44px;align-items:center}</style>
</head><body><header><nav aria-label="Principal"><details${open ? " open" : ""}><summary aria-label="Menu">≡</summary>
<ul><li><a href="/">Início</a></li></ul></details></nav></header><main><section id="abertura"><h1>Teste</h1></section></main></body></html>`,
  );
  return dir;
}

const touch = (dir: string) =>
  checkInBrowser(dir, { widths: [360] }).then((result) =>
    result.findings.filter((finding) => finding.check === "touch-target"),
  );

describe("touch targets in a closed menu", () => {
  it("skips the links of a closed menu", async () => {
    expect(await touch(page(false))).toEqual([]);
  });

  it("still measures them once the menu is open", async () => {
    expect((await touch(page(true))).map((finding) => finding.message)).toEqual([
      expect.stringContaining('"Início"'),
    ]);
  });
});
