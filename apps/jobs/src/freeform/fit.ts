import { appendFile } from "node:fs/promises";
import { join } from "node:path";
import { serveDir } from "@brotasites/reviewer";
import type { Browser } from "@playwright/test";

// Long words (docs/freeform.md). A title drawn for "Bruto Burger" may one day hold "Comercial
// Nossa Senhora Aparecida". The size that fits is measured here for the words the page has now,
// with no model, so the client's next edit fits too.

/** Each size is measured where its range begins, the narrowest it will ever be. */
const RANGES = [320, 360, 390, 480, 640, 768, 1024, 1280, 1536, 1920] as const;
/** Smaller than this is not a title: the word stays as it is and the checks say so. */
const SMALLEST = 16;

/** Writes the sizes at the end of the page's CSS. Returns how many titles it had to touch. */
export async function fitTitles(
  browser: Browser,
  dir: string,
  page?: string,
  base = "/",
): Promise<number> {
  const folder = page ? `${page}/` : "";
  const server = await serveDir(dir, base);
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const rules: string[] = [];
  const touched = new Set<string>();
  try {
    const tab = await context.newPage();
    await tab.goto(`${server.url}${folder}`, { waitUntil: "load" });
    await tab.evaluate(() => document.fonts.ready);
    for (const [at, width] of RANGES.entries()) {
      await tab.setViewportSize({ width, height: 800 });
      const sizes = await tab.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("[data-fit]")].flatMap((title) => {
          const style = getComputedStyle(title);
          const room =
            title.clientWidth -
            Number.parseFloat(style.paddingLeft) -
            Number.parseFloat(style.paddingRight);
          if (room <= 0) return [];
          const ruler = document.createElement("span");
          ruler.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap";
          title.append(ruler);
          let widest = 0;
          for (const word of (title.textContent ?? "").split(/\s+/)) {
            ruler.textContent = word;
            widest = Math.max(widest, ruler.getBoundingClientRect().width);
          }
          ruler.remove();
          if (widest <= room) return [];
          const size = Number.parseFloat(style.fontSize);
          return [{ id: title.dataset.fit ?? "", size: size * (room / widest) * 0.98 }];
        }),
      );
      const next = RANGES[at + 1];
      const media = `(min-width:${width}px)${next ? ` and (max-width:${next - 0.02}px)` : ""}`;
      const fits = sizes.filter((item) => item.size >= SMALLEST);
      if (fits.length === 0) continue;
      for (const { id } of fits) touched.add(id);
      rules.push(
        `@media ${media}{${fits
          .map(({ id, size }) => `[data-fit="${id}"]{font-size:${Math.floor(size * 10) / 10}px}`)
          .join("")}}`,
      );
    }
  } finally {
    await context.close();
    await server.close();
  }
  if (rules.length > 0) await appendFile(join(dir, folder, "site.css"), `\n${rules.join("\n")}\n`);
  return touched.size;
}
