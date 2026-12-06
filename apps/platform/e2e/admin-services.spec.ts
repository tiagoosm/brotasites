import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { findContrastIssues } from "./support/contrast";
import { emptyServices, padaria, SITE, siteRow, withSite } from "./support/supabase";
import { findSmallTargets } from "./support/targets";

// Serviços > Uso (E52 PR 3): each service's usage against its limit, the level in
// words as well as color, the 30-day chart with its table, "sem dados" (never 0) where nothing
// was read, and "Atualizar agora" refused within 5 minutes. Desktop and phone, axe, contrast,
// 44px targets.

const MB = 1024 ** 2;

function day(offset: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - offset);
  return date.toISOString().slice(0, 10);
}

function collected(): Record<string, unknown> {
  const base = emptyServices() as { services: Array<{ id: string; metrics: unknown[] }> };
  const series = Array.from({ length: 30 }, (_, index) => ({
    day: day(29 - index),
    // Two days without a collection: gaps, not zeros.
    value: index === 10 || index === 11 ? null : (300 + index * 5) * MB,
  }));
  const supabase = base.services.find((service) => service.id === "supabase");
  if (supabase) {
    supabase.metrics = [
      {
        key: "db_bytes",
        label: "Banco de dados",
        unit: "bytes",
        period: "now",
        value: 425 * MB,
        asOf: day(0),
        stale: false,
        limit: 500 * MB,
        level: "alert",
        costUsd: 0,
        quality: "real",
        toVerify: false,
        missingReason: null,
        series,
      },
    ];
  }
  const ai = base.services.find((service) => service.id === "ai");
  if (ai) {
    ai.metrics = [
      {
        key: "spend_month",
        label: "Gasto do mês",
        unit: "usd",
        period: "month",
        value: 12.5,
        asOf: day(0),
        stale: false,
        limit: null,
        level: "none",
        costUsd: 12.5,
        quality: "real",
        toVerify: false,
        missingReason: null,
        series: series.map((point) => ({ ...point, value: point.value === null ? null : 0.4 })),
      },
    ];
  }
  return { ...base, collectedAt: new Date().toISOString() };
}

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

test("before any collection, every value reads as missing, never 0", async ({ page, context }) => {
  await withSite(context, admin());
  await page.goto("/admin/servicos");
  await expect(page.getByRole("heading", { level: 1, name: "Uso dos serviços" })).toBeVisible();
  await expect(page.getByText('Ainda sem coleta: use "Atualizar agora".')).toBeVisible();
  await expect(page.getByText(/falta o token de leitura da Cloudflare/).first()).toBeVisible();
  // PR 4: stub payments are never shown; Vercel has no reader yet.
  await expect(
    page
      .getByRole("region", { name: "Pagamentos (Stripe)" })
      .getByText(
        "Sem dados ainda: os pagamentos reais começam quando a Stripe for ligada em modo real.",
      ),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Vercel (plataforma)" }).getByText(/Limites a verificar/),
  ).toBeVisible();
  await expect(page.getByRole("img")).toHaveCount(0);
  await a11y(page);
});

test("a metric past 80 % says so in words, with the chart and its table", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await withSite(context, admin({ services: collected() }));
  const started = Date.now();
  await page.goto("/admin/servicos");
  const card = page.getByRole("region", { name: "Supabase" });
  await expect(card.getByText("425 MB de 500 MB (85%)")).toBeVisible();
  console.log(`servicos loaded in ${Date.now() - started} ms`);
  await expect(card.getByText("Perto do limite", { exact: true })).toBeVisible();
  const chart = card.getByRole("img", { name: /Banco de dados, 30 dias/ });
  await expect(chart).toBeVisible();
  await card.getByText("Ver valores").click();
  // The two missing days are "sem dados" in the table, not 0 MB.
  await expect(card.getByRole("cell", { name: "sem dados" })).toHaveCount(2);
  await expect(page.getByText("IA no mês (real)")).toBeVisible();
  await a11y(page);
  await page.screenshot({
    path: `test-results/e52-servicos-${test.info().project.name}.png`,
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test("Atualizar agora collects, and a second try within minutes is refused politely", async ({
  page,
  context,
}) => {
  const state = await withSite(context, admin({ services: collected() }));
  await page.goto("/admin/servicos");
  await page.getByRole("button", { name: "Atualizar agora" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Valores atualizados agora." }),
  ).toBeVisible();
  expect(state.adminPosts.map((post) => post.path)).toContain("/api/admin/services/refresh");
  state.servicesRefresh = 429;
  await page.getByRole("button", { name: "Atualizar agora" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Atualizado há pouco. Tente de novo em alguns minutos." }),
  ).toBeVisible();
});

test("no sideways scroll on a phone", async ({ page, context, isMobile }) => {
  test.skip(!isMobile, "phone only");
  await withSite(context, admin({ services: collected() }));
  await page.goto("/admin/servicos");
  await expect(page.getByRole("region", { name: "Supabase" })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
