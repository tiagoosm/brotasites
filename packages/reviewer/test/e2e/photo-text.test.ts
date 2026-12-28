import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { syntheticPhoto } from "@brotasites/generator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkInBrowser } from "../../src/index.js";

// E64: text over a photo on a page without the catalog's classes.

const dir = mkdtempSync(join(tmpdir(), "photo-text-"));
const page = (scrim: string) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>Teste</title><style>
body{margin:0;background:#fff;color:#111}section{position:relative;display:grid}
section>*{grid-area:1/1}img{width:100%;height:400px;object-fit:cover}
.veil{background:${scrim}}h1,p{color:#fff;z-index:1;align-self:center;margin:0}p{align-self:end;font-size:16px}
</style></head><body><main><section id="abertura"><img src="/p.jpg" alt="Foto"><div class="veil"></div>
<h1>Pão quente</h1><p>Todo dia, às seis</p></section><p style="color:#111">Fora da foto</p></main></body></html>`;

beforeAll(async () => writeFileSync(join(dir, "p.jpg"), await syntheticPhoto("bright-wide")));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const findings = async (scrim: string) => {
  writeFileSync(join(dir, "index.html"), page(scrim));
  const result = await checkInBrowser(dir, { widths: [360], freeform: true });
  return result.findings.filter((item) => item.check === "photo-text-contrast");
};

describe("photo-text-contrast", () => {
  it("fails white letters on a light photo, and only those", async () => {
    const found = await findings("transparent");
    expect(found.map((item) => item.where)).toEqual(["hero", "hero"]);
    expect(found.map((item) => item.message).join()).not.toContain("Fora da foto");
  });

  it("leaves alone what nobody sees yet: a closed answer, a hidden menu", async () => {
    writeFileSync(
      join(dir, "index.html"),
      page("rgba(0,0,0,.75)").replace(
        "</section>",
        `<details style="align-self:start;z-index:1;color:#fff"><summary>Pergunta</summary>
<p style="height:80px">Resposta</p></details><nav style="visibility:hidden;align-self:start">Menu do dia</nav></section>`,
      ),
    );
    const { findings } = await checkInBrowser(dir, { widths: [360], freeform: true });
    expect(findings.filter((item) => item.check === "photo-text-contrast")).toEqual([]);
  });

  it("passes the same letters over a scrim", async () => {
    expect(await findings("rgba(0,0,0,.75)")).toEqual([]);
  });
});
