import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// The Blocks Lab (src/lab/BlocksLab.astro, docs/blocks.md): every primitive in 4 states, at
// 1280px and at 320px, under the sites' CSP. Projects "blocks-desktop" and "blocks-320".

const CSP =
  "default-src 'none'; img-src 'self'; style-src 'self'; font-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
const states = ["foto-boa", "foto-fraca", "sem-foto", "minimo", "tom-escuro"];
const blockTypes = [
  "texto",
  "titulo",
  "imagem",
  "grade",
  "lista",
  "citacao",
  "faixa",
  "cartoes",
  "linha-do-tempo",
  "tabela-precos",
  "faq",
  "horarios",
  "galeria",
  "chamada",
];

test.beforeEach(async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Monday 10:00 in Brasília, so "open now" and today's row never change the picture.
  await page.clock.setFixedTime(new Date("2026-10-26T13:00:00Z"));
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (!url.startsWith(baseURL ?? "")) return route.abort();
    if (route.request().resourceType() !== "document") return route.continue();
    const response = await route.fetch();
    return route.fulfill({
      response,
      headers: { ...response.headers(), "content-security-policy": CSP },
    });
  });
});

test("draws every primitive in each state", async ({ page }) => {
  await page.goto("/blocos-lab/");
  for (const state of states) {
    const drawn = await page
      .locator(`[data-state="${state}"] [data-block]`)
      .evaluateAll((items) => items.map((item) => item.getAttribute("data-block")));
    expect(new Set(drawn), state).toEqual(new Set(blockTypes));
  }
});

test("drops images and galleries whose files are missing", async ({ page }) => {
  await page.goto("/blocos-lab/");
  const missing = page.locator('[data-state="sem-foto"]');
  await expect(missing.locator("img")).toHaveCount(0);
  await expect(missing.locator(".b-gallery")).toHaveCount(0);
  await expect(page.locator('[data-state="foto-boa"] .b-gallery img').first()).toBeVisible();
});

test("runs under the CSP with no inline style or script", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy|Refused to/i.test(message.text())) violations.push(message.text());
  });
  await page.goto("/blocos-lab/");
  expect(violations).toEqual([]);
  await expect(page.locator("[style]")).toHaveCount(0);
  await expect(page.locator("script:not([src]):not([type='application/ld+json'])")).toHaveCount(0);
});

test("passes axe in every state", async ({ page }) => {
  await page.goto("/blocos-lab/");
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`),
  ).toEqual([]);
});

test("keeps the long-text state in the page, with nothing cut", async ({ page }) => {
  await page.goto("/blocos-lab/");
  const state = page.locator('[data-state="texto-longo"]');
  await expect(state.locator("[data-block]")).toHaveCount(13);
  const clipped = await state
    .locator("h3, p, li, summary, dd, dt, blockquote")
    .evaluateAll((items) => items.filter((item) => item.scrollWidth > item.clientWidth + 1).length);
  expect(clipped).toBe(0);
});

// The state without photos carries the marks of new sites (titles-fit, finish-fine).
test("keeps door and board names readable and door corners soft on a new site", async ({
  page,
}) => {
  await page.goto("/blocos-lab/");
  const state = page.locator('[data-state="sem-foto"]');
  await state.evaluate((el) => (el as HTMLElement).style.setProperty("--radius-lg", "0px"));
  const names = await state
    .locator(".b-door-title, .b-price-lead .b-price-name")
    .evaluateAll((items) =>
      items.map((item) => {
        const range = document.createRange();
        range.selectNodeContents(item);
        const text = item.querySelector(".title-fit") ?? item;
        const size = Number.parseFloat(getComputedStyle(text).fontSize);
        const words = (item.textContent ?? "").trim().split(/\s+/).length;
        const lines = Math.round(range.getBoundingClientRect().height / (size * 1.1));
        return { name: item.textContent, size, broken: lines > words };
      }),
    );
  expect(names.length).toBeGreaterThan(6);
  expect(names.filter(({ size, broken }) => size < 18 || broken)).toEqual([]);
  const square = await state.locator(".b-doors").evaluateAll(
    (lists) =>
      lists.filter((list) => {
        const first = getComputedStyle(list.firstElementChild as Element);
        const last = getComputedStyle(list.lastElementChild as Element);
        return (
          Number.parseFloat(first.borderTopLeftRadius) < 12 ||
          Number.parseFloat(last.borderBottomRightRadius) < 12
        );
      }).length,
  );
  expect(square).toBe(0);
});

test("never scrolls sideways", async ({ page }) => {
  await page.goto("/blocos-lab/");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("lays cards and grids in their columns: one on a phone, all of them on a desktop", async ({
  page,
}, testInfo) => {
  await page.goto("/blocos-lab/");
  const tracks = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        '[data-state="foto-boa"] .b-cards, [data-state="foto-boa"] .b-grid',
      ),
    ].map((el) => ({
      cols: Number(/b-cols-(\d)/.exec(el.className)?.[1] ?? 1),
      tracks: getComputedStyle(el).gridTemplateColumns.split(" ").length,
    })),
  );
  expect(tracks.length).toBeGreaterThan(2);
  const desktop = testInfo.project.name === "blocks-desktop";
  for (const { cols, tracks: n } of tracks) expect(n).toBe(desktop ? cols : 1);
});

test("keeps links and questions at least 44 px tall and reachable by keyboard", async ({
  page,
}) => {
  await page.goto("/blocos-lab/");
  const small = await page
    .locator("main a, main summary")
    .evaluateAll((items) =>
      items
        .filter((item) => item.getBoundingClientRect().height < 44)
        .map((item) => item.textContent?.trim()),
    );
  expect(small).toEqual([]);
  await page.keyboard.press("Tab");
  const focused = await page.evaluate(() => document.activeElement?.tagName);
  expect(["A", "SUMMARY"]).toContain(focused);
  const outline = await page.evaluate(
    () => getComputedStyle(document.activeElement as Element).outlineStyle,
  );
  expect(outline).not.toBe("none");
});

test("matches the approved picture of the full state", async ({ page }) => {
  await page.goto("/blocos-lab/");
  // Photos load lazily: bring each into view and wait until every one has arrived.
  for (const image of await page.locator('[data-state="foto-boa"] img').all()) {
    await image.scrollIntoViewIfNeeded();
  }
  await page.waitForFunction(() =>
    [...document.querySelectorAll('[data-state="foto-boa"] img')].every(
      (img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0,
    ),
  );
  await page.evaluate(() => document.fonts.ready);
  // Sticky step numbers move with the scroll: take the picture from the top.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('[data-state="foto-boa"]')).toHaveScreenshot("foto-boa.png", {
    maxDiffPixelRatio: 0.03,
    animations: "disabled",
  });
});
