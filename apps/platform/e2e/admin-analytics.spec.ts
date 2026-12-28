import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import type { AnalyticsRow } from "../src/lib/admin/analytics";
import { findContrastIssues } from "./support/contrast";
import { SITE, withSite } from "./support/supabase";
import { findSmallTargets } from "./support/targets";

// Panel step 4: "Análises". The page says since when it counts, the funnel leaves out visits it
// did not count for the whole period, and the platform's counter sends no more than it should.

const january = (from: number, to: number) =>
  Array.from(
    { length: to - from + 1 },
    (_, index) => `2027-01-${String(from + index).padStart(2, "0")}`,
  );

const row = (over: Partial<AnalyticsRow> = {}): AnalyticsRow => ({
  visitsSince: "2026-12-01",
  visits: january(1, 10).map((day, index) => ({
    day,
    views: 30 + index * 4,
    visitors: 12 + ((index * 5) % 9),
  })),
  labels: [
    { kind: "page", label: "/", views: 210, visitors: 120 },
    { kind: "page", label: "/cadastro", views: 44, visitors: 38 },
    { kind: "page", label: "/criar/negocio", views: 31, visitors: 22 },
    { kind: "source", label: "Instagram", views: 80, visitors: 80 },
    { kind: "source", label: "Direto", views: 50, visitors: 50 },
    { kind: "source", label: "Google", views: 24, visitors: 24 },
    { kind: "campaign", label: "natal-2026", views: 12, visitors: 12 },
    { kind: "device", label: "Celular", views: 110, visitors: 110 },
    { kind: "device", label: "Computador", views: 44, visitors: 44 },
  ],
  signUpVisitors: 38,
  accounts: january(2, 10).map((day, index) => ({ day, count: 1 + (index % 3) })),
  sites: january(3, 10).map((day, index) => ({ day, count: 1 + (index % 2) })),
  funnel: {
    started: 12,
    negocio: 11,
    marca: 10,
    secoes: 9,
    conteudo: 6,
    contato: 6,
    directions: 6,
    chosen: 5,
    built: 5,
    paid: 2,
    live: 2,
  },
  categories: [
    { label: "Padaria", count: 4 },
    { label: "Barbearia", count: 2 },
  ],
  cities: [
    { label: "Santos", count: 5 },
    { label: "Campinas", count: 1 },
  ],
  plans: [{ plan: "completo", purpose: "publish", count: 2, cents: 59400 }],
  siteVisitsSince: "2027-01-03",
  siteVisits: january(3, 10).map((day, index) => ({ day, visits: 5 + index, views: 9 + index })),
  topSites: [{ siteId: SITE, name: "Padaria do Zé", visits: 68, views: 100 }],
  ...over,
});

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

test("visits, the whole funnel, the business and the client sites", async ({ page, context }) => {
  await withSite(context, { admin: true, analytics: row() });
  await page.goto("/admin/analises");
  await expect(page.getByRole("heading", { level: 1, name: "Análises" })).toBeVisible();
  await expect(page.getByText(/Contadas desde 01\/12\/2026/)).toBeVisible();
  const sources = page.getByRole("list", { name: "De onde vieram" });
  await expect(sources.getByRole("listitem").first()).toContainText("Instagram");
  const funnel = page.getByRole("list", { name: "Etapas do funil" });
  await expect(funnel.getByRole("listitem").first()).toContainText("Visitaram a plataforma");
  await expect(funnel.getByText("Passo 4 respondido: Conteúdo")).toBeVisible();
  await expect(funnel.getByText(/Maior perda/)).toHaveCount(1);
  await expect(page.getByRole("list", { name: "Receita por plano" })).toContainText("Completo");
  await expect(page.getByRole("link", { name: "Padaria do Zé" })).toHaveAttribute(
    "href",
    `/admin/sites/${SITE}`,
  );
  await a11y(page);
  await page.screenshot({
    path: `test-results/panel-analises-${test.info().project.name}.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "Mês" }).click();
  await expect(page).toHaveURL(/periodo=mes/);
  await expect(page.getByText(/As visitas entram aqui quando o período inteiro/)).toBeVisible();
  await expect(funnel.getByText("Visitaram a plataforma")).toHaveCount(0);
});

test("the first day: nothing counted, nothing drawn as zero, and what is missing is said", async ({
  page,
  context,
}) => {
  await withSite(context, {
    admin: true,
    siteVisitsState: "unreadable",
    analytics: row({
      visitsSince: null,
      visits: [],
      labels: [],
      signUpVisitors: 0,
      accounts: [],
      sites: [],
      funnel: {},
      categories: [],
      cities: [],
      plans: [],
      siteVisitsSince: null,
      siteVisits: [],
      topSites: [],
    }),
  });
  await page.goto("/admin/analises");
  await expect(page.getByText(/Nenhuma visita contada ainda/)).toHaveCount(2);
  await expect(page.getByText("Ninguém começou no período.")).toBeVisible();
  await expect(page.getByText(/Não deu para ler a Cloudflare agora/)).toBeVisible();
  await a11y(page);
});

test("a failure offers another try", async ({ page, context }) => {
  await withSite(context, { admin: true });
  await page.goto("/admin/analises");
  await expect(page.getByText("Não foi possível abrir as análises.")).toBeVisible();
});

test.describe("the platform's counter", () => {
  test("sends the page and the link's labels, once, without cookies or storage", async ({
    page,
    context,
  }) => {
    await context.addInitScript(() =>
      Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }),
    );
    const sent: unknown[] = [];
    await context.route("**/api/visita", (route) => {
      sent.push(route.request().postDataJSON());
      return route.fulfill({ status: 204 });
    });
    await page.goto("/ajuda?utm_source=instagram&utm_campaign=natal&segredo=1");
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({
      pagina: "/ajuda",
      de: "",
      origem: "instagram",
      campanha: "natal",
    });
    await page.waitForTimeout(500);
    expect(sent).toHaveLength(1);
    expect(await context.cookies()).toEqual([]);
    expect(await page.evaluate(() => Object.keys({ ...localStorage, ...sessionStorage }))).toEqual(
      [],
    );
  });

  test("the route takes a page from our own address only, and always answers the same", async ({
    page,
  }) => {
    await page.goto("/ajuda");
    const post = (body: unknown) =>
      page.evaluate(
        (data) =>
          fetch("/api/visita", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(data),
          }).then((response) => response.status),
        body,
      );
    expect(await post({ pagina: "/ajuda", de: "", origem: null, campanha: null })).toBe(204);
    expect(await post({ pagina: 1 })).toBe(400);
    const outside = await page.request.post("/api/visita", {
      headers: { origin: "https://exemplo.net" },
      data: { pagina: "/", de: "", origem: null, campanha: null },
    });
    expect(outside.status()).toBe(403);
  });
});
