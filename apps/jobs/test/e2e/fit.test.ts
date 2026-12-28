import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkInBrowser } from "@brotasites/reviewer";
import { chromium } from "@playwright/test";
import { expect, it } from "vitest";
import { fitTitles } from "../../src/freeform/fit.js";

// E64: "Aparecida" broke in the middle on a narrow phone, in a title drawn for "Bruto Burger".

it("makes a long word fit the title, and leaves the sizes that were right", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fit-"));
  await mkdir(join(dir, "sobre"));
  const page = (css: string, title: string) => `<!doctype html><html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Teste</title>
<link rel="stylesheet" href="${css}"></head><body><main><section id="abertura">
<h1 data-fit="0">${title}</h1><p>Um texto qualquer.</p></section></main></body></html>`;
  const css = `@layer site{body{margin:0;font-family:sans-serif}section{padding:20px}
h1{font-size:clamp(6rem,24vw,14rem);overflow-wrap:anywhere;margin:0}}`;
  await writeFile(join(dir, "index.html"), page("/site.css", "Comercial Nossa Senhora Aparecida"));
  await writeFile(join(dir, "site.css"), css);
  await writeFile(join(dir, "sobre", "index.html"), page("/sobre/site.css", "Zé"));
  await writeFile(join(dir, "sobre", "site.css"), css);
  const browser = await chromium.launch(
    process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  );
  const broken = async () => {
    const { findings } = await checkInBrowser(dir, {
      browser,
      widths: [360, 768],
      screenshotWidths: [],
      freeform: true,
    });
    return findings.filter((item) => item.check === "broken-word").map((item) => item.message);
  };
  try {
    expect((await broken()).join()).toContain("Palavra quebrada");
    expect(await fitTitles(browser, dir)).toBe(1);
    expect(await broken()).toEqual([]);
    expect(await fitTitles(browser, dir, "sobre")).toBe(0);
  } finally {
    await browser.close();
  }
});
