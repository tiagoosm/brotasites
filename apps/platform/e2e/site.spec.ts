import { formSteps12 as formSteps } from "@brotasites/schema/v1.2";
import { expect, type Page, test } from "@playwright/test";

// The public site: home with the stem, help, terms and privacy.

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;
const pages = ["/", "/ajuda", "/termos", "/privacidade"];

test("the home page presents the 5 steps in the form's order, then the 2 closings", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("5 passos e seu site pronto.");
  await expect(
    page.getByText("Responda, escolha entre 3 visuais e publique.", { exact: true }),
  ).toBeVisible();
  const stem = page.getByRole("list", { name: "Os 5 passos e o que vem depois" });
  await expect(stem.getByRole("heading", { level: 3 })).toHaveText([
    ...formSteps.map((step) => step.question),
    "Escolha entre 3 visuais",
  ]);
  // A point per step, then the 2 closings without a number.
  await expect(stem.locator(":scope > li")).toHaveCount(7);
  await expect(stem.getByText(/^Passo \d de 5 · /)).toHaveText(
    formSteps.map((step, index) => `Passo ${index + 1} de 5 · ${step.title}`),
  );
  await expect(stem.getByText("Pronto. Seu site no ar.")).toBeVisible();

  await page.getByRole("main").getByRole("link", { name: "Criar meu site" }).first().click();
  // The account comes before the first question.
  await expect(page).toHaveURL(/\/cadastro\?voltar=%2Fcriar$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Crie a sua conta");
});

test("with reduced motion the stem is shown fully grown", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/");
  // The ink's mask line is whole (no scroll-driven drawing), every leaf is open.
  await expect(page.locator(".stem-ink-line")).toHaveCSS("stroke-dashoffset", "0px");
  await expect(page.locator(".stem-ink-line")).toHaveCSS("animation-name", "none");
  for (const leaf of await page.locator(".stem-leaf").all()) {
    await expect(leaf).toHaveCSS("opacity", "1");
    await expect(leaf).toHaveCSS("animation-name", "none");
  }
  await context.close();
});

test("every page has one title, the landmarks and no sideways scroll", async ({ page }) => {
  test.setTimeout(60_000);
  for (const path of pages) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }), path).toHaveCount(1);
    await expect(page.getByRole("banner"), path).toBeVisible();
    await expect(page.getByRole("main"), path).toBeVisible();
    await expect(page.getByRole("contentinfo"), path).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBe(0);
  }
});

test("the header and footer lead to every page", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  // The footer has only what the header lacks (E29): Ajuda lives in the header.
  for (const [name, path] of [
    ["Termos de uso", "/termos"],
    ["Privacidade", "/privacidade"],
  ] as const) {
    await footer.getByRole("link", { name }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  }
  await expect(footer.getByRole("link", { name: "Ajuda" })).toHaveCount(0);
  if (!isPhone(page)) {
    await page.getByRole("banner").getByRole("link", { name: "Ajuda" }).click();
    await expect(page).toHaveURL(/\/ajuda$/);
    await page.getByRole("banner").getByRole("link", { name: "Como funciona" }).click();
    await expect(page).toHaveURL(/\/#como-funciona$/);
  }
});

test("the phone menu works with the keyboard", async ({ page }) => {
  test.skip(!isPhone(page), "The menu exists only on phones");
  await page.goto("/");
  const open = page.getByRole("button", { name: "Abrir menu" });
  const menu = page.getByRole("dialog", { name: "Menu" });
  // The button only responds once the page's script has loaded; retry until it does.
  await expect(async () => {
    await open.focus();
    await page.keyboard.press("Enter");
    await expect(menu).toBeVisible({ timeout: 1000 });
  }).toPass();
  // Focus stays inside while it is open.
  for (let i = 0; i < 8; i++) await page.keyboard.press("Tab");
  expect(await menu.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(open).toBeFocused();

  await open.click();
  await menu.getByRole("link", { name: "Ajuda" }).click();
  await expect(page).toHaveURL(/\/ajuda$/);
  await expect(menu).toBeHidden();
});

test("help answers open from a direct link and the contents lead to each part", async ({
  page,
}) => {
  await page.goto("/ajuda#quanto-custa");
  const question = page.getByRole("button", { name: "Quanto custa?" });
  await expect(question).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("region", { name: "Quanto custa?" })).toBeVisible();

  const contents = page.getByRole("navigation", { name: "Nesta página" });
  if (isPhone(page)) await contents.locator("summary").click();
  await contents.getByRole("link", { name: "Seus dados e informações" }).click();
  await expect(page.getByRole("heading", { name: "Seus dados e informações" })).toBeInViewport();
});

test("terms and privacy show their date and no review notice", async ({ page }) => {
  for (const path of ["/termos", "/privacidade"]) {
    await page.goto(path);
    await expect(page.getByText(/^Atualizado em /)).toBeVisible();
    await expect(page.locator("body")).not.toContainText(/revisão jurídica|draft/);
  }
});

test("search engines get the sitemap and the public pages only", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const path of ["/ajuda", "/termos", "/privacidade"]) expect(sitemap).toContain(path);
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /criar");
  // One address for everything (E28): the sitemap, robots and the share image all use the
  // platform's address, and never the team's host or the previews'.
  const origins = new Set(
    [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (match) => new URL(match[1] as string).origin,
    ),
  );
  expect(origins.size).toBe(1);
  const [origin] = [...origins];
  expect(robots).toContain(`Sitemap: ${origin}/sitemap.xml`);
  for (const text of [sitemap, robots]) {
    expect(text).not.toMatch(/admin\.|previa\./);
  }
});

test("the share image uses the platform's address", async ({ page, request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const origin = new URL(/<loc>([^<]+)<\/loc>/.exec(sitemap)?.[1] as string).origin;
  await page.goto("/");
  const image = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(new URL(image as string).origin).toBe(origin);
});

test("HSTS goes only with HTTPS in production, never over plain HTTP (E28)", async ({
  request,
}) => {
  // The test server is a production build behind no proxy: HTTPS is what Vercel reports.
  const plain = await request.get("/");
  expect(plain.headers()["strict-transport-security"]).toBeUndefined();
  const https = await request.get("/", { headers: { "x-forwarded-proto": "https" } });
  expect(https.headers()["strict-transport-security"]).toBe("max-age=31536000; includeSubDomains");
});

test("the site has a favicon, app icons and a manifest", async ({ page, request }) => {
  for (const path of ["/favicon.ico", "/icon.png", "/apple-icon.png", "/manifest.webmanifest"]) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
  await page.goto("/");
  await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute("href", /icon|favicon/);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
});

test("questions are headings with buttons that open by keyboard", async ({ page }) => {
  await page.goto("/");
  const question = page
    .getByRole("heading", { level: 3, name: "Quanto custa?" })
    .getByRole("button");
  await expect(question).toHaveAttribute("aria-expanded", "false");
  const panel = page.locator(`[id="${await question.getAttribute("aria-controls")}"]`);
  await expect(panel).toBeHidden();

  await question.focus();
  await page.keyboard.press("Enter");
  await expect(question).toHaveAttribute("aria-expanded", "true");
  await expect(panel).toBeVisible();
  await expect(question).toHaveCSS("outline-style", "solid");

  await page.keyboard.press("Space");
  await expect(question).toHaveAttribute("aria-expanded", "false");
  await expect(panel).toBeHidden();
});

test("the vine decoration is there only with a mouse, never in the way", async ({ page }) => {
  await page.goto("/");
  const vine = page.getByTestId("site-vine");
  if (page.viewportSize() && isPhone(page)) {
    // The phone project emulates a touch screen: no vine at all.
    await expect(vine).toHaveCount(0);
    return;
  }
  // Any width with a mouse now (E18): the whole page, kept off the content by the shader.
  await expect(vine).toHaveCount(1);
  await expect(vine).toHaveCSS("pointer-events", "none");
  await expect(vine).toHaveAttribute("aria-hidden", "true");
  await expect(vine).toHaveCSS("position", "fixed");
  // Below the header, which stays on top of it.
  await expect(vine).toHaveCSS("z-index", "20");
});

test("the contact addresses: footer, Ajuda, Termos and Privacidade, email only (E28)", async ({
  page,
}) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "contato@brotasites.com.br" })).toHaveAttribute(
    "href",
    "mailto:contato@brotasites.com.br",
  );
  await page.goto("/ajuda");
  const help = page.locator("#contato");
  await expect(help.getByRole("heading")).toHaveText("Fale com a gente");
  await expect(help.getByRole("link", { name: "contato@brotasites.com.br" })).toBeVisible();
  await page.goto("/privacidade");
  await expect(
    page.getByText("Contato para assuntos de privacidade: privacidade@brotasites.com.br."),
  ).toBeVisible();
  await expect(
    page.getByText(/acesso, correção ou exclusão.*privacidade@brotasites\.com\.br/),
  ).toBeVisible();
  await page.goto("/termos");
  await expect(page.getByText(/Denuncie por e-mail para abuso@brotasites\.com\.br/)).toBeVisible();
  await expect(
    page.getByText("Contato: contato@brotasites.com.br.", { exact: false }),
  ).toBeVisible();
  // No contact form anywhere.
  expect(await page.locator("form textarea").count()).toBe(0);
});
