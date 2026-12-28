import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { findContrastIssues } from "./support/contrast";
import { padaria, SITE, sampleTrends, siteRow, withSite } from "./support/supabase";
import { findSmallTargets } from "./support/targets";

// E52 PR 5: Receita e lucro, Qualidade and the funnel's trends. Test payments are never
// revenue ("Sem dados ainda", no profit, costs still shown); the period switch lives in the
// address; a loss is said in words; a source that could not be read is named, never drawn as
// zeros. Desktop and phone, axe, contrast, 44 px targets.

const admin = (extra: Record<string, unknown> = {}) => ({
  site: siteRow("live", { subdomain: "padaria-do-ze", id: SITE }),
  draft: padaria,
  admin: true,
  ...extra,
});

async function a11y(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(axe.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual(
    [],
  );
  expect(await findContrastIssues(page)).toEqual([]);
  expect(await findSmallTargets(page)).toEqual([]);
}

test("with test payments only, revenue reads Sem dados ainda and costs still show", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await withSite(context, admin());
  const started = Date.now();
  await page.goto("/admin/receita");
  await expect(page.getByRole("heading", { level: 1, name: "Receita e lucro" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Custos (US$)" })).toBeVisible();
  console.log(`receita loaded in ${Date.now() - started} ms`);
  await expect(
    page
      .getByRole("region", { name: "Receita líquida (R$)" })
      .getByText(
        /Sem dados ainda: os pagamentos reais começam quando a Stripe for ligada em modo real/,
      ),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Lucro (R$)" }).getByText(/Sem dados ainda/),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: /Custos \(US\$\), 30 dias/ })).toBeVisible();
  await expect(page.getByText(/câmbio de R\$\s5,50 por dólar, a verificar/)).toBeVisible();
  await a11y(page);
  await page.screenshot({
    path: `test-results/e52-receita-${test.info().project.name}.png`,
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test("the period switch changes the buckets and stays in the address", async ({
  page,
  context,
}) => {
  await withSite(context, admin());
  await page.goto("/admin/receita");
  await page.getByRole("button", { name: "Mês" }).click();
  await expect(page).toHaveURL(/periodo=mes/);
  await expect(page.getByRole("button", { name: "Mês" })).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("img", { name: /Custos \(US\$\), 12 meses de jan\/26 a dez\/26/ }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Mês" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Custos · Neste mês")).toBeVisible();
});

test("real revenue shows profit, and a loss is said in words", async ({ page, context }) => {
  const revenue = Array.from({ length: 30 }, (_, i) => (i === 29 ? 0 : i === 28 ? 297 : 0));
  await withSite(context, admin({ trends: (period: string) => sampleTrends(period, { revenue }) }));
  await page.goto("/admin/receita");
  const profit = page.getByRole("region", { name: "Lucro (R$)" });
  await expect(profit.getByText("prejuízo", { exact: true })).toBeVisible();
  await expect(page.getByText("Prejuízo no período")).toBeVisible();
  await profit.getByText("Ver valores").click();
  await expect(profit.getByRole("cell", { name: /\(prejuízo\)/ }).first()).toBeVisible();
  await a11y(page);
});

test("Qualidade names a source it could not read instead of drawing zeros", async ({
  page,
  context,
}) => {
  await withSite(
    context,
    admin({
      trends: (period: string) => sampleTrends(period, { unreadable: ["falhas de geração"] }),
    }),
  );
  await page.goto("/admin/qualidade");
  await expect(page.getByRole("heading", { level: 1, name: "Qualidade" })).toBeVisible();
  await expect(
    page.getByText("Não deu para ler: falhas de geração.", { exact: false }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Falhas de geração" })
      .getByText(/Não deu para ler estes dados/),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Tempo médio de revisão" }).getByRole("strong"),
  ).toHaveText("4 h");
  await a11y(page);
  await page.screenshot({
    path: `test-results/e52-qualidade-${test.info().project.name}.png`,
    fullPage: true,
  });
});

test("a period with no approval says so, never that the data could not be read", async ({
  page,
  context,
}) => {
  await withSite(
    context,
    admin({ trends: (period: string) => sampleTrends(period, { noApprovals: true }) }),
  );
  await page.goto("/admin/qualidade");
  const card = page.getByRole("region", { name: "Tempo médio de revisão" });
  await expect(card.getByText("Nenhuma aprovação da equipe nestes períodos.")).toBeVisible();
  await expect(card.getByText(/Não deu para ler/)).toHaveCount(0);
});

test("the funnel's trends link to the stage numbers, and a failed reading offers a retry", async ({
  page,
  context,
}) => {
  const state = await withSite(context, admin());
  await page.goto("/admin/funil");
  await expect(page.getByRole("heading", { level: 1, name: "Tendências do funil" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Sites publicados" })).toBeVisible();
  await expect(
    page.getByRole("main").getByRole("paragraph").getByRole("link", { name: "Números do funil" }),
  ).toHaveAttribute("href", "/admin/visao-geral");
  await a11y(page);
  await page.screenshot({
    path: `test-results/e52-funil-${test.info().project.name}.png`,
    fullPage: true,
  });
  state.trendsFail = true;
  await page.getByRole("button", { name: "Semana" }).click();
  await expect(page.getByText("Não foi possível abrir o funil.")).toBeVisible();
  state.trendsFail = false;
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.getByRole("region", { name: "Sites publicados" })).toBeVisible();
});

test("no sideways scroll on a phone", async ({ page, context, isMobile }) => {
  test.skip(!isMobile, "phone only");
  await withSite(context, admin());
  for (const path of ["/admin/receita", "/admin/qualidade", "/admin/funil"]) {
    await page.goto(path);
    await expect(page.getByRole("img").first()).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  }
});
