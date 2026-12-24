import { gzipSync } from "node:zlib";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, type Response, test } from "@playwright/test";

// The 1.3 multipage fixture (E56 PR 5a): the Padaria with a menu page, an about page and the
// rest as anchors. Projects "v13-desktop" (1280px) and "v13-320", under the sites' CSP.

const CSP =
  "default-src 'none'; img-src 'self'; style-src 'self'; font-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

test.beforeEach(async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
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

async function sitemapPaths(page: Page): Promise<string[]> {
  const response = await page.request.get("/sitemap.xml");
  expect(response.ok()).toBe(true);
  const xml = await response.text();
  return [...xml.matchAll(/<loc>https:\/\/[^/]+(\/[^<]*)<\/loc>/g)].map((match) => match[1] ?? "/");
}

test("lists the home page and every page the rule made in the sitemap", async ({ page }) => {
  expect(await sitemapPaths(page)).toEqual(["/", "/sobre/", "/cardapio/"]);
  const robots = await (await page.request.get("/robots.txt")).text();
  expect(robots).toMatch(/^Sitemap: https:\/\/padaria-do-ze\.[^/]+\/sitemap\.xml$/m);
});

test("gives every page its own title, description, canonical and one h1", async ({ page }) => {
  for (const path of await sitemapPaths(page)) {
    await page.goto(path);
    await expect(page.locator("h1")).toHaveCount(1);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(canonical?.endsWith(path)).toBe(true);
    expect(await page.locator('meta[name="description"]').getAttribute("content")).toBeTruthy();
    const ld = await page.locator('script[type="application/ld+json"]').textContent();
    expect(() => JSON.parse(ld ?? "")).not.toThrow();
  }
  await page.goto("/cardapio/");
  await expect(page).toHaveTitle("Cardápio | Padaria do Zé, Santa Rita do Sapucaí");
});

test("runs every page under the CSP with no inline style or script", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  for (const path of await sitemapPaths(page)) {
    await page.goto(path);
    await expect(page.locator("[style]")).toHaveCount(0);
    await expect(page.locator("script:not([src]):not([type='application/ld+json'])")).toHaveCount(
      0,
    );
  }
  expect(errors).toEqual([]);
});

test("passes axe on every page", async ({ page }) => {
  for (const path of await sitemapPaths(page)) {
    await page.goto(path);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(results.violations.map((v) => `${path} ${v.id}`)).toEqual([]);
  }
});

test("never scrolls sideways", async ({ page }) => {
  for (const path of await sitemapPaths(page)) {
    await page.goto(path);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("links every navbar and site map item to a page or a section that exists", async ({
  page,
}) => {
  for (const path of await sitemapPaths(page)) {
    await page.goto(path);
    const hrefs = await page
      .locator(".site-nav a, .footer-sitemap a, .teaser-link")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of new Set(hrefs)) {
      const [target = "/", hash] = href.split("#");
      const url = target === "" ? path : target;
      const response = await page.request.get(url);
      expect(response.ok(), `${path} → ${href}`).toBe(true);
      if (hash) {
        expect(await response.text(), `${path} → ${href}`).toContain(`id="${hash}"`);
      }
    }
  }
});

test("marks the current page in the navbar", async ({ page }) => {
  await page.goto("/cardapio/");
  await expect(page.locator('.site-nav a[aria-current="page"]').first()).toHaveText("Cardápio");
});

test("orders an item through WhatsApp with its name", async ({ page }) => {
  await page.goto("/cardapio/");
  const button = page.getByRole("link", { name: "Pedir este item: Coxinha" });
  await expect(button).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/\d+\?text=Ol%C3%A1!%20Quero%20pedir%3A%20Coxinha$/,
  );
  const box = await button.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
});

test("opens the phone menu with the keyboard and closes it with Escape", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "v13-320", "the menu exists on phones");
  await page.goto("/cardapio/");
  const toggle = page.locator("summary.nav-toggle");
  await expect(page.locator(".nav-list")).toBeHidden();
  await toggle.focus();
  await page.keyboard.press("Enter");
  const menu = page.locator(".nav-menu-list");
  await expect(menu).toBeVisible();
  const box = await menu.boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(toggle).toBeFocused();
});

test("keeps the contact button in the header", async ({ page }) => {
  await page.goto("/sobre/");
  await expect(page.locator(".site-header .header-cta")).toBeVisible();
});

/** The speed budget (E63), in KB as the Worker sends them (text compressed). */
const budget = { text: 45, font: 170, image: 260 };

test("keeps every page inside the speed budget, with nothing jumping", async ({ page }) => {
  for (const path of await sitemapPaths(page)) {
    const spent = { text: 0, font: 0, image: 0 };
    const reads: Promise<void>[] = [];
    const fonts: string[] = [];
    const count = (response: Response) => {
      if (response.request().resourceType() === "font")
        fonts.push(new URL(response.url()).pathname);
      reads.push(
        response.body().then((body) => {
          const kind = response.request().resourceType();
          if (kind === "font" || kind === "image") spent[kind] += body.length / 1024;
          else spent.text += gzipSync(body).length / 1024;
        }),
      );
    };
    page.on("response", count);
    await page.goto(path, { waitUntil: "networkidle" });
    page.off("response", count);
    await Promise.all(reads);
    if (path === "/") expect(spent.image).toBeGreaterThan(0);
    const shift = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let total = 0;
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries())
              total += (entry as unknown as { value: number }).value;
          }).observe({ type: "layout-shift", buffered: true });
          setTimeout(() => resolve(total), 100);
        }),
    );
    for (const kind of ["text", "font", "image"] as const) {
      expect(spent[kind], `${path} ${kind}`).toBeLessThan(budget[kind]);
    }
    expect(spent.text, `${path} was measured`).toBeGreaterThan(5);
    // The title and text fonts are asked for early, exist, and come down once each.
    const early = await page
      .locator('link[rel="preload"][as="font"]')
      .evaluateAll((links) =>
        links.map((link) => new URL((link as HTMLLinkElement).href).pathname),
      );
    expect(early).toHaveLength(2);
    for (const font of early) expect(fonts.filter((item) => item === font)).toHaveLength(1);
    expect(shift, `${path} layout shift`).toBeLessThan(0.1);
  }
});

test("tells search engines the trade, the phone and the hours (E63)", async ({ page }) => {
  await page.goto("/");
  const data = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}",
  );
  expect(data["@type"]).toBe("Bakery");
  expect(data.telephone).toMatch(/^\+55\d{10,11}$/);
  expect(data.openingHoursSpecification.length).toBeGreaterThan(0);
});
