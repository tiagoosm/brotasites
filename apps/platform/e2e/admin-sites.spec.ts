import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { findContrastIssues } from "./support/contrast";
import { padaria, SITE, siteRow, USER, withSite } from "./support/supabase";
import { findSmallTargets } from "./support/targets";

// Sites (E52 PR 2): "No ar" with plan, client, domain, version and deploy; "Em produção" with
// stage, time in stage (estimated before it was recorded), AI cost and the stuck bands; and
// "Precisam de atenção" with retry after a confirmation and a way to write to the client. On a
// desktop (table) and a phone (cards), with axe, contrast and 44px targets.

const site = (status: string) => ({
  site: siteRow(status, { subdomain: "padaria-do-ze" }),
  draft: padaria,
  admin: true,
});

async function a11y(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(axe.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual(
    [],
  );
  expect(await findContrastIssues(page)).toEqual([]);
  expect(await findSmallTargets(page)).toEqual([]);
}

const row = (over: Record<string, unknown>) => ({
  id: SITE,
  subdomain: "padaria-do-ze",
  name: "Padaria do Zé",
  status: "building",
  since: new Date(Date.now() - 50 * 60_000).toISOString(),
  sinceEstimated: false,
  band: "urgent",
  aiCostUsd: 0.42,
  rounds: 2,
  lastFailure: null,
  ownerEmail: USER.email,
  canRetry: false,
  ...over,
});

test.describe("desktop", () => {
  test.skip(({ isMobile }) => isMobile, "the table is for desktops");

  test("No ar shows plan, client, own domain, version and last deploy", async ({
    page,
    context,
  }) => {
    await withSite(context, site("live"));
    const started = Date.now();
    await page.goto("/admin/sites");
    const tabs = page.getByRole("navigation", { name: "Páginas desta seção" });
    await expect(tabs.getByRole("link")).toHaveText([
      "No ar",
      "Em produção",
      "Precisam de atenção",
      "Revisão",
    ]);
    await expect(tabs.getByRole("link", { name: "No ar" })).toHaveAttribute("aria-current", "page");
    const table = page.getByRole("table", { name: "Sites publicados" });
    const line = table.getByRole("row").filter({ hasText: "Padaria do Zé" });
    await expect(line).toContainText("Completo");
    await expect(line).toContainText(USER.email);
    await expect(line).toContainText("www.padariadoze.com.br");
    await expect(line).toContainText("No ar");
    await expect(line).toContainText("v3");
    await expect(line.getByRole("link", { name: /Ver o site/ })).toHaveAttribute(
      "href",
      /^https:\/\/padaria-do-ze\./,
    );
    console.log(`Sites > No ar: content in ${Date.now() - started} ms`);
    await a11y(page);
    await page.screenshot({ path: "test-results/e52-sites-no-ar-desktop.png", fullPage: true });
  });

  test("a column that could not be read says so, never a guess", async ({ page, context }) => {
    await withSite(context, { ...site("live"), sitesUnreadable: ["publicações"] });
    await page.goto("/admin/sites");
    await expect(page.getByRole("alert").filter({ hasText: "Não deu para ler" })).toContainText(
      "publicações",
    );
  });

  test("Em produção puts the stuck first, with the stage's time and AI cost", async ({
    page,
    context,
  }) => {
    await withSite(context, {
      ...site("building"),
      pipeline: {
        rows: [
          row({}),
          row({
            id: "s2",
            name: "Salão da Ana",
            subdomain: "salao-da-ana",
            status: "in_review",
            band: "ok",
            sinceEstimated: true,
            since: new Date(Date.now() - 3 * 3_600_000).toISOString(),
            aiCostUsd: null,
          }),
        ],
        unreadable: ["custo de IA e falhas"],
        truncated: true,
      },
    });
    const started = Date.now();
    await page.goto("/admin/sites/producao");
    const table = page.getByRole("table", { name: "Em produção" });
    const rows = table.getByRole("row");
    await expect(rows.nth(1)).toContainText("Padaria do Zé");
    await expect(rows.nth(1)).toContainText("Montando");
    await expect(rows.nth(1)).toContainText("Parado demais");
    await expect(rows.nth(1)).toContainText("50 min");
    await expect(rows.nth(1)).toContainText("US$ 0,42");
    await expect(rows.nth(2)).toContainText("3 h (estimado)");
    await expect(rows.nth(2)).toContainText("sem dados ainda");
    await expect(rows.nth(2).getByRole("link", { name: "Revisar" })).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "Não deu para ler" })).toContainText(
      "custo de IA",
    );
    await expect(page.getByText("Lista cortada:")).toBeVisible();
    console.log(`Sites > Em produção: content in ${Date.now() - started} ms`);
    await a11y(page);
    await page.screenshot({ path: "test-results/e52-sites-producao-desktop.png", fullPage: true });
  });

  test("Precisam de atenção runs a failed site again after a confirmation", async ({
    page,
    context,
  }) => {
    const state = await withSite(context, site("needs_attention"));
    await page.goto("/admin/sites/atencao");
    const line = page
      .getByRole("table", { name: "Precisam de atenção" })
      .getByRole("row")
      .filter({ hasText: "Padaria do Zé" });
    await expect(line).toContainText("Montar o site");
    await expect(line.getByRole("link", { name: "Contatar cliente" })).toHaveAttribute(
      "href",
      new RegExp(`^mailto:${USER.email}`),
    );
    await a11y(page);
    await page.screenshot({ path: "test-results/e52-sites-atencao-desktop.png", fullPage: true });
    await line.getByRole("button", { name: "Tentar de novo" }).click();
    expect(state.adminPosts).toEqual([]);
    await line.getByRole("button", { name: "Confirmar: tentar de novo" }).click();
    await expect
      .poll(() => state.adminPosts.at(-1))
      .toEqual({ path: `/api/admin/sites/${SITE}/retry`, body: { confirm: true } });
  });

  test("nothing stuck says so", async ({ page, context }) => {
    await withSite(context, site("live"));
    await page.goto("/admin/sites/atencao");
    await expect(page.getByText("Nenhum site parado ou com falha.")).toBeVisible();
    await page.goto("/admin/sites/producao");
    await expect(page.getByText("Nenhum site em produção agora.")).toBeVisible();
  });
});

test.describe("phone", () => {
  test.skip(({ isMobile }) => !isMobile, "the cards are for phones");

  test("each site is a card, and nothing scrolls sideways", async ({ page, context }) => {
    await withSite(context, { ...site("building"), pipeline: { rows: [row({})], unreadable: [] } });
    await page.goto("/admin/sites/producao");
    const cards = page.getByRole("list", { name: "Em produção" });
    await expect(cards.getByRole("listitem").first()).toContainText("Parado demais");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      375,
    );
    await a11y(page);
    await page.screenshot({ path: "test-results/e52-sites-producao-phone.png", fullPage: true });

    await withSite(context, site("live"));
    await page.goto("/admin/sites");
    await expect(
      page.getByRole("list", { name: "Sites publicados" }).getByRole("listitem").first(),
    ).toContainText("Completo");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      375,
    );
    await a11y(page);
    await page.screenshot({ path: "test-results/e52-sites-no-ar-phone.png", fullPage: true });
  });
});
