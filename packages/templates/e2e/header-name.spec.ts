import { expect, type Page, test } from "@playwright/test";

// The business name in the phone header wraps only between words, next to the menu and the
// "Chamar no WhatsApp" button, in the three directions (sites from e2e/build-names.mjs). The
// footer draws the same name larger, beside or under its mark.

const WIDTHS = [320, 360, 390];
const directions = ["fiel-a-marca", "evolucao", "contraste"];

/** Words of the name in a part of the page that are drawn on more than one line. */
async function brokenWords(page: Page, part: string): Promise<string[]> {
  await page.evaluate(() => document.fonts.ready);
  return page.locator(`${part} .mark-name`).evaluate((name) => {
    const text = name.firstChild as Text;
    // A word drawn on two lines has rectangles at two heights.
    return [...text.data.matchAll(/\S+/g)]
      .filter((word) => {
        const range = document.createRange();
        range.setStart(text, word.index);
        range.setEnd(text, word.index + word[0].length);
        return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size > 1;
      })
      .map((word) => word[0]);
  });
}

/** The name in the footer: its size, and how far it runs past the container's right edge. */
async function measureFooter(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  return page.locator(".site-footer .mark-name").evaluate((name) => {
    const content = document.createRange();
    content.selectNodeContents(name);
    const container = name.closest(".container") as HTMLElement;
    const inner =
      container.getBoundingClientRect().right -
      Number.parseFloat(getComputedStyle(container).paddingRight);
    return {
      fontSize: Number.parseFloat(getComputedStyle(name).fontSize),
      past: content.getBoundingClientRect().right - inner,
    };
  });
}

async function measure(page: Page) {
  const broken = await brokenWords(page, ".site-header");
  const header = await page.evaluate(() => {
    const name = document.querySelector(".site-header .mark-name") as HTMLElement;
    const content = document.createRange();
    content.selectNodeContents(name);
    const items = [
      content,
      document.querySelector(".site-header .nav-menu"),
      document.querySelector(".site-header .header-cta"),
    ].flatMap((item) => (item ? [item.getBoundingClientRect()] : []));
    return {
      fontSize: Number.parseFloat(getComputedStyle(name).fontSize),
      overlaps: items.some((item, index) =>
        items
          .slice(index + 1)
          .some(
            (other) =>
              item.left < other.right &&
              other.left < item.right &&
              item.top < other.bottom &&
              other.top < item.bottom,
          ),
      ),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      // body clips sideways overflow, so the last item is checked against the screen too.
      right: Math.max(...items.map((item) => item.right)),
    };
  });
  return { broken, ...header };
}

for (const width of WIDTHS) {
  for (const site of [
    ...directions.flatMap((id) => [`${id}-words`, `${id}-caps`]),
    "v12-words",
    "logo-words",
  ]) {
    test(`${site} at ${width}px: keeps every word of the name whole`, async ({ page }) => {
      await page.setViewportSize({ width, height: 780 });
      await page.goto(`/${site}/`);
      const header = await measure(page);
      expect(header.broken).toEqual([]);
      expect(header.fontSize).toBeGreaterThanOrEqual(12);
      expect(header.overlaps).toBe(false);
      expect(header.overflow).toBeLessThanOrEqual(0);
      expect(header.right).toBeLessThanOrEqual(width);
    });

    test(`${site} at ${width}px: keeps the footer's name whole`, async ({ page }) => {
      await page.setViewportSize({ width, height: 780 });
      await page.goto(`/${site}/`);
      expect(await brokenWords(page, ".site-footer")).toEqual([]);
      const footer = await measureFooter(page);
      expect(footer.fontSize).toBeGreaterThanOrEqual(12);
      expect(footer.past).toBeLessThanOrEqual(1);
    });
  }

  for (const id of directions) {
    test(`${id}-long at ${width}px: a very long word never scrolls sideways`, async ({ page }) => {
      await page.setViewportSize({ width, height: 780 });
      await page.goto(`/${id}-long/`);
      const header = await measure(page);
      expect(header.fontSize).toBeGreaterThanOrEqual(12);
      expect(header.overlaps).toBe(false);
      expect(header.overflow).toBeLessThanOrEqual(0);
      expect(header.right).toBeLessThanOrEqual(width);
      const footer = await measureFooter(page);
      expect(footer.fontSize).toBeGreaterThanOrEqual(12);
      expect(footer.past).toBeLessThanOrEqual(1);
    });
  }
}

// The footer's columns are narrower on a computer than on a phone.
for (const site of ["fiel-a-marca-words", "evolucao-words", "contraste-words", "contraste-caps"]) {
  for (const width of [768, 1024, 1280]) {
    test(`${site} at ${width}px: keeps the footer's name whole in its column`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/${site}/`);
      expect(await brokenWords(page, ".site-footer")).toEqual([]);
      expect((await measureFooter(page)).past).toBeLessThanOrEqual(1);
    });
  }
}
