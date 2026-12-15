// Renders the two covers to ../../capa-9x16.png and ../../capa-4x5.png (Playwright, Chromium).
const { chromium } = require("playwright");
const path = require("path");
(async () => {
  const browser = await chromium.launch();
  for (const [file, w, h] of [["capa-9x16", 1080, 1920], ["capa-4x5", 1080, 1350]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await page.goto("file://" + path.join(__dirname, file + ".html"), { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(__dirname, "..", "..", file + ".png") });
    await page.close();
  }
  await browser.close();
})();
