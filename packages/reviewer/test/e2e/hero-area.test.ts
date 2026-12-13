import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkInBrowser } from "../../src/index.js";

// E57 PR 3: on a compact hero the text block stays under 45% of the hero's height on the computer,
// and on the phone the main button is on the first screen.

function page(options: { compact?: boolean; textPx: number; buttonTop?: number }): string {
  const dir = mkdtempSync(join(tmpdir(), "brotasites-hero-area-"));
  const compact = options.compact ?? true;
  const buttonTop = options.buttonTop ?? 0;
  writeFileSync(
    join(dir, "index.html"),
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Teste</title>
<style>body{margin:0;font:16px/1.5 sans-serif;color:#111;background:#fff}
#abertura{position:relative;height:600px;overflow:hidden}
.text{position:absolute;top:40px;left:16px;right:16px;height:${options.textPx}px}
h1{margin:0;font-size:32px;line-height:40px}
p{margin:0}
.hero-actions{position:absolute;left:0;top:${buttonTop}px}
.btn-primary{display:inline-flex;align-items:center;min-height:48px;padding:0 16px;background:#111;color:#fff}
.art{position:absolute;inset:0}
.filler{height:${options.textPx - 40}px}</style>
</head><body><main><section id="abertura"${compact ? ' class="hero-compact"' : ""}>
<div class="art" aria-hidden="true"><p>Arte</p></div>
<div class="text"><h1>Padaria do Zé</h1><p class="filler">Pão fresco todo dia.</p>
<div class="hero-actions"><a class="btn-primary" href="#contato">Falar no WhatsApp</a></div></div>
</section><section id="contato"><h2>Contato</h2></section></main></body></html>`,
  );
  return dir;
}

const heroChecks = (dir: string, width: number) =>
  checkInBrowser(dir, { widths: [width] }).then((result) =>
    result.findings.filter(
      (finding) => finding.check === "hero-text-area" || finding.check === "hero-first-screen",
    ),
  );

describe("compact hero in the browser", () => {
  it("flags text taking most of the hero on the computer", async () => {
    expect(await heroChecks(page({ textPx: 400 }), 1280)).toEqual([
      expect.objectContaining({
        check: "hero-text-area",
        severity: "high",
        where: "hero",
        message: "Texto ocupa 67% da altura do topo (máximo 45%).",
      }),
    ]);
  });

  it("passes a compact text block", async () => {
    expect(await heroChecks(page({ textPx: 200 }), 1280)).toEqual([]);
  });

  it("flags a main button below the phone's first screen", async () => {
    expect(await heroChecks(page({ textPx: 200, buttonTop: 820 }), 360)).toEqual([
      expect.objectContaining({
        check: "hero-first-screen",
        severity: "high",
        where: "hero",
        message: "O botão do topo fica fora da primeira tela do celular.",
      }),
    ]);
  });

  it("leaves a hero without the compact class alone", async () => {
    const dir = page({ compact: false, textPx: 400, buttonTop: 820 });
    expect(await heroChecks(dir, 1280)).toEqual([]);
    expect(await heroChecks(dir, 360)).toEqual([]);
  });
});
