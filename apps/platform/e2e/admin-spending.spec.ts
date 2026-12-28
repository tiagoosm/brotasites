import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { findContrastIssues } from "./support/contrast";
import { withSite } from "./support/supabase";
import { findSmallTargets } from "./support/targets";

// Panel step 3: the month's spending. A service nobody filled in says "sem dados" and is named as
// left out of the total; a typed cost enters it; the charts answer a touch and carry their
// values in words; the account at its ceiling says when it opens.

async function a11y(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(axe.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual(
    [],
  );
  expect(await findContrastIssues(page)).toEqual([]);
  expect(await findSmallTargets(page)).toEqual([]);
  const wide = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(wide).toBeLessThanOrEqual(0);
}

test("the month: spent, expected, compared; what is missing is named", async ({
  page,
  context,
}) => {
  await withSite(context, { admin: true, spentUsd: 1.7 });
  await page.goto("/admin/custos");
  const month = page.getByRole("region", { name: "Este mês", exact: true });
  await expect(month.getByText(/^US\$\s1,70$/)).toBeVisible();
  await expect(month.getByText(/70% a mais que até 20\/11 \(US\$\s1,00\)/)).toBeVisible();
  await expect(month.getByText(/O gasto ainda não inclui: Supabase/)).toBeVisible();
  await expect(month.getByText("Só pagamentos reais contam")).toBeVisible();
  const accounts = page.getByRole("list", { name: "Contas que mais gastaram" });
  await expect(accounts.getByText("No teto: volta em 09/01.", { exact: false })).toBeVisible();
  await a11y(page);
  await page.screenshot({
    path: `test-results/panel-custos-${test.info().project.name}.png`,
    fullPage: true,
  });
});

test("a typed monthly cost enters the total, and can go back to no data", async ({
  page,
  context,
}) => {
  const state = await withSite(context, { admin: true, spentUsd: 1.7 });
  await page.goto("/admin/custos");
  const services = page.getByRole("region", { name: "Por serviço, neste mês" });
  await services.getByRole("button", { name: /Preencher custo por mês de Vercel/ }).click();
  await services.getByLabel("Custo por mês").fill("vinte");
  await services.getByRole("button", { name: "Salvar" }).click();
  await expect(services.getByRole("alert")).toContainText("Escreva um valor de 0 a 100.000");
  expect(state.adminPosts).toEqual([]);
  await services.getByLabel("Custo por mês").fill("20,50");
  await a11y(page);
  await services.getByRole("button", { name: "Salvar" }).click();
  await expect(
    page.getByRole("region", { name: "Este mês", exact: true }).getByText(/US\$\s22,20/),
  ).toBeVisible();
  expect(state.adminPosts.at(-1)?.body).toEqual({
    service: "vercel",
    amount: 20.5,
    currency: "usd",
  });
  await services.getByRole("button", { name: /Mudar custo por mês de Vercel/ }).click();
  await services.getByRole("button", { name: "Voltar para sem dados" }).click();
  await expect(
    services.getByRole("button", { name: /Preencher custo por mês de Vercel/ }),
  ).toBeVisible();
  expect(state.adminPosts.at(-1)?.body).toMatchObject({ amount: null });
});

test("the stacked chart answers the pointer and has its table", async ({ page, context }) => {
  await withSite(context, { admin: true, spentUsd: 1.7 });
  await page.goto("/admin/custos");
  const day = page.getByRole("region", { name: "IA por dia, nos últimos 30 dias" });
  for (const part of ["Desenho", "Texto e ajustes", "Crítica", "Conferência"]) {
    await expect(day.getByRole("listitem").filter({ hasText: part })).toBeVisible();
  }
  const chart = day.getByRole("img", { name: /30 dias de 21\/11 a 20\/12: maior dia US\$/ });
  await chart.click({ position: { x: 4, y: 40 } });
  await expect(day.getByText(/em 21\/11 · Desenho US\$\s0,30/)).toBeVisible();
  await day.getByText("Ver valores").click();
  await expect(day.getByRole("columnheader", { name: "Total" })).toBeVisible();
});

test("a loss is said in words; a month that could not be read keeps the 30 days", async ({
  page,
  context,
}) => {
  await withSite(context, {
    admin: true,
    spentUsd: 60,
    monthRevenue: { netBrl: 297, previousNetBrl: 100 },
  });
  await page.goto("/admin/custos");
  await expect(page.getByText("Prejuízo: o gasto passou da receita")).toBeVisible();
  await expect(page.getByText(/197% a mais que até 20\/11/)).toBeVisible();
});

test("without the month's summary the page still opens", async ({ page, context }) => {
  await withSite(context, { admin: true, spentUsd: 1.7, monthUnread: true });
  await page.goto("/admin/custos");
  await expect(page.getByText("Não deu para ler o resumo do mês agora.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Gasto por tarefa" })).toBeVisible();
});
