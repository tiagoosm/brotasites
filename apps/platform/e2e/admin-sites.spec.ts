import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { findContrastIssues } from "./support/contrast";
import { padaria, SITE, siteRow, USER, withSite } from "./support/supabase";
import { findSmallTargets } from "./support/targets";

// Sites: "Todos" with every site, drafts included, the count of each status as its filter, the
// search and a failure that never reads as an empty list. E52 PR 2: "No ar" with plan, client, domain, version and deploy; "Em produção" with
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

const listed = (over: Record<string, unknown>) => ({
  id: SITE,
  name: "Padaria do Zé",
  ownerEmail: USER.email,
  status: "live",
  offlineBy: null,
  deleteAfter: null,
  since: new Date(Date.now() - 3 * 86_400_000).toISOString(),
  sinceEstimated: false,
  plan: "completo",
  refunded: false,
  subdomain: "padaria-do-ze",
  domain: null,
  updatedAt: "2026-12-28T13:00:00Z",
  ...over,
});

const everySite = [
  listed({}),
  listed({
    id: "s2",
    name: "Salão da Ana",
    ownerEmail: "ana@example.com",
    status: "awaiting_approval",
    plan: null,
    subdomain: null,
  }),
  listed({ id: "s3", name: null, status: "draft", plan: null, subdomain: null }),
];

test.describe("desktop", () => {
  test.skip(({ isMobile }) => isMobile, "the table is for desktops");

  test("Todos lists every site, drafts included, and filters by status", async ({
    page,
    context,
  }) => {
    const state = await withSite(context, { ...site("live"), allSites: everySite });
    await page.goto("/admin/sites");
    const tabs = page.getByRole("navigation", { name: "Páginas desta seção" });
    await expect(tabs.getByRole("link", { name: "Todos" })).toHaveAttribute("aria-current", "page");
    const table = page.getByRole("table", { name: "Todos os sites" });
    const line = (text: string) => table.getByRole("row").filter({ hasText: text });
    await expect(line("Padaria do Zé")).toContainText("No ar");
    await expect(line("Padaria do Zé")).toContainText("há 3 dias");
    await expect(line("Padaria do Zé")).toContainText("Completo");
    await expect(
      line("Padaria do Zé").getByRole("link", { name: /padaria-do-ze\./ }),
    ).toBeVisible();
    await expect(line("Salão da Ana")).toContainText("Aguardando o cliente");
    await expect(line("Salão da Ana")).toContainText("ana@example.com");
    await expect(line("Salão da Ana")).toContainText("Ainda não pagou");
    await expect(line("Site sem nome")).toContainText("Rascunho");
    await a11y(page);
    await page.screenshot({ path: "test-results/e65-sites-todos-desktop.png" });

    const filters = page.getByRole("group", { name: "Filtrar por status" });
    await expect(filters.getByRole("button")).toHaveText([
      "Todos (3)",
      "Rascunho (1)",
      "Aguardando o cliente (1)",
      "No ar (1)",
    ]);
    await filters.getByRole("button", { name: "Aguardando o cliente (1)" }).click();
    await expect(table.getByRole("row")).toHaveCount(2);
    await expect(line("Salão da Ana")).toBeVisible();
    // The filter is kept on the way back from a site.
    await expect(page).toHaveURL(/\/admin\/sites\?status=awaiting_approval$/);
    await page.reload();
    await expect(table.getByRole("row")).toHaveCount(2);

    await filters.getByRole("button", { name: "Todos (3)" }).click();
    await page.getByLabel("Buscar por nome, e-mail ou endereço").fill("ana@example.com");
    await page.getByRole("button", { name: "Buscar", exact: true }).click();
    await expect(page.getByRole("status")).toContainText('1 site para "ana@example.com"');
    // The e-mail goes in the body, never in an address.
    expect(state.adminPosts.at(-1)?.body).toEqual({ q: "ana@example.com", status: "", page: 0 });
    await expect(page).toHaveURL(/\/admin\/sites$/);
    await page.getByRole("button", { name: "Limpar busca" }).click();
    await expect(table.getByRole("row")).toHaveCount(4);
  });

  test("a list that could not be read is an error, never an empty list", async ({
    page,
    context,
  }) => {
    const state = await withSite(context, { ...site("live"), allSitesFail: true });
    await page.goto("/admin/sites");
    await expect(page.getByRole("alert").filter({ hasText: "ler os sites" })).toBeVisible();
    await expect(page.getByText("Ainda não há sites.")).toHaveCount(0);
    await expect(page.getByText("Nenhum site encontrado.")).toHaveCount(0);
    state.allSitesFail = false;
    await page.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(page.getByRole("table", { name: "Todos os sites" })).toContainText(
      "Padaria do Zé",
    );
  });

  test("No ar shows plan, client, own domain, version and last deploy", async ({
    page,
    context,
  }) => {
    await withSite(context, site("live"));
    const started = Date.now();
    await page.goto("/admin/sites/no-ar");
    const tabs = page.getByRole("navigation", { name: "Páginas desta seção" });
    await expect(tabs.getByRole("link")).toHaveText([
      "Todos",
      "No ar",
      "Em produção",
      "Precisam de atenção",
      "Incidentes",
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
    await page.goto("/admin/sites/no-ar");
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
            status: "building",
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

    await withSite(context, { ...site("live"), allSites: everySite });
    await page.goto("/admin/sites");
    await expect(
      page.getByRole("list", { name: "Todos os sites" }).getByRole("listitem").nth(1),
    ).toContainText("Aguardando o cliente");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      375,
    );
    await a11y(page);
    await page.screenshot({ path: "test-results/e65-sites-todos-phone.png", fullPage: true });

    await page.goto("/admin/sites/no-ar");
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
