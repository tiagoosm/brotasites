import { appendFile } from "node:fs/promises";
import { join } from "node:path";
import { serveDir } from "@brotasites/reviewer";
import type { Browser, Page } from "@playwright/test";

// Long words (docs/freeform.md). A title drawn for "Bruto Burger" may one day hold "Comercial
// Nossa Senhora Aparecida". The size that fits is measured here for the words the page has now,
// with no model, so the client's next edit fits too.

/** Each size is measured where its range begins, the narrowest it will ever be. */
const RANGES = [320, 360, 390, 480, 640, 768, 1024, 1280, 1536, 1920] as const;
/** Smaller than this is not a title: the word stays as it is and the checks say so. */
const SMALLEST = 16;

/**
 * The elements, as selectors, that a movement still hides at the end of the page: ours or one the
 * drawing wrote. The scroll drives them, so one held by a box of its own, or with a range longer
 * than the page, would stay half way, and its text half hidden.
 */
async function stuck(tab: Page): Promise<string[]> {
  await tab.emulateMedia({ reducedMotion: "no-preference" });
  const found = new Set<string>();
  for (const [width, height] of [
    [390, 600],
    [1280, 800],
    [1920, 1200],
  ] as const) {
    await tab.setViewportSize({ width, height });
    const moves = await tab.evaluate(async () => {
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      for (const image of document.images) image.loading = "eager";
      await Promise.race([
        Promise.all([...document.images].map((image) => image.decode().catch(() => {}))),
        new Promise((resolve) => setTimeout(resolve, 5_000)),
      ]);
      scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
      await frame();
      await frame();
      const pathTo = (element: Element): string => {
        const parent = element.parentElement;
        if (!parent) return ":root";
        return `${pathTo(parent)}>:nth-child(${[...parent.children].indexOf(element) + 1})`;
      };
      return document.getAnimations().flatMap((animation) => {
        const effect = animation.effect as KeyframeEffect | null;
        const target = effect?.target;
        if (!target || !animation.timeline || animation.timeline instanceof DocumentTimeline) {
          return [];
        }
        // The last pixel of the page can be a fraction the scroll never reaches.
        const over = Number(effect.getComputedTiming().progress ?? 1) > 0.95;
        const hides = effect
          .getKeyframes()
          .some((step) => ["opacity", "clipPath", "filter"].some((name) => name in step));
        const inMask = target.classList.contains("bs-i");
        return over || !(hides || inMask) ? [] : [pathTo(target) + (effect.pseudoElement ?? "")];
      });
    });
    for (const move of moves) found.add(move);
  }
  return [...found];
}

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
    const still = await stuck(tab);
    if (still.length > 0) {
      rules.push(`${still.join(",")}{animation:none!important}`);
    }
  } finally {
    await context.close();
    await server.close();
  }
  if (rules.length > 0) await appendFile(join(dir, folder, "site.css"), `\n${rules.join("\n")}\n`);
  return touched.size;
}
