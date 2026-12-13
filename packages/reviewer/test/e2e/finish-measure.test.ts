import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { checkInBrowser } from "../../src/index.js";

// E57 PR 5: the finish rubric measured in the browser on a hand-made page.

const page = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Teste</title>
<style>
body{margin:0;font:16px/1.5 sans-serif;background:#fff;color:#111}
section{position:relative}
.rich{background:#eee;padding:120px 24px}
.label{font-size:14px;margin:0}
.section-title{font-size:40px;margin:0}
.bare{padding:10px 24px;background:#eee}
.bare h2{font-size:18px;margin:0}
.over{padding:120px 24px;background:#ddd}
.over p{position:absolute;top:130px;left:24px;margin:0}
.deco{padding:120px 24px}
.tilted{rotate:-2deg;width:1100px}.tilted p{margin:0}.tilted .close{margin-top:6px}
.deco .num{position:absolute;top:110px;left:20px;font-size:80px;margin:0}
</style></head><body><main>
<section id="rich" class="rich"><p class="label">Etiqueta</p><h2 class="section-title">Título grande</h2>
<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/></svg><p>Texto.</p></section>
<section id="bare" class="bare teaser-section"><h2>Pequeno</h2><p>Texto.</p></section>
<section id="over" class="over"><p class="label">Etiqueta</p><h2 class="section-title">Título</h2><p>Primeiro parágrafo sobreposto</p><p>Segundo parágrafo sobreposto</p></section>
<section id="faq" class="over2"><p class="label">Dúvidas</p><h2 class="section-title">Perguntas</h2><details><summary>Pergunta?</summary><p>Resposta escondida.</p></details></section>
<section id="tilt" class="deco"><p class="label">Recados</p><h2 class="section-title">Notas</h2><div class="tilted"><p>Primeira linha de um recado bem comprido que ocupa a largura inteira do cartão girado</p><p class="close">Assinatura</p></div></section>
<section id="deco" class="deco"><p class="label">Etiqueta</p><h2 class="section-title">Título</h2><p class="num" aria-hidden="true">01</p><p>Texto ao lado do número decorativo.</p></section>
</main></body></html>`;

const dirs: string[] = [];
afterAll(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

async function sections() {
  const dir = await mkdtemp(join(tmpdir(), "brotasites-finish-"));
  dirs.push(dir);
  await writeFile(join(dir, "index.html"), page);
  const result = await checkInBrowser(dir, { widths: [1280], screenshotWidths: [] });
  const list = result.metrics[0]?.sections ?? [];
  return (id: string) => {
    const found = list.find((item) => item.id === id);
    if (!found) throw new Error(`no ${id} in ${JSON.stringify(list)}`);
    return found;
  };
}

describe("finish measured in the browser (E57 PR 5)", () => {
  it("scores each section", async () => {
    const of = await sections();
    expect(of("rich")).toMatchObject({ score: 5, missing: [], overlap: false });
    const bare = of("bare");
    expect(bare.score).toBe(1);
    expect([...bare.missing].sort()).toEqual(["edge", "hierarchy", "identity", "piece", "space"]);
    const over = of("over");
    expect(over.overlap).toBe(true);
    expect(over.score).toBeLessThanOrEqual(2);
    expect(of("deco").overlap).toBe(false);
    expect(of("faq").overlap).toBe(false);
    expect(of("tilt").overlap).toBe(false);
    // A short section that links to an own page is told apart from the variants.
    expect(of("bare").teaser).toBe(true);
    expect(of("rich").teaser).toBeUndefined();
  }, 60_000);
});
