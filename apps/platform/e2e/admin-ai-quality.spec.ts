import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { findContrastIssues } from "./support/contrast";
import { padaria, SITE, siteRow, withSite } from "./support/supabase";
import { findSmallTargets } from "./support/targets";

// E56 PR 8, "IA e gosto": the team reads the critic's scores, the review's incidents, variety,
// the learned weights and the evaluator's runs, in a period of 7, 30 or 90 days.

const criteria = { hierarchy: 82, rhythm: 74, legibility: 90, briefFit: 77, imageUse: 68 };

const quality = {
  reviews: 14,
  scored: 12,
  criteria,
  meanScore: 78,
  belowBar: 2,
  escalated: 3,
  weekly: [
    { key: "2026-11-23", label: "23/11", value: 74 },
    { key: "2026-11-30", label: "30/11", value: 77 },
    { key: "2026-12-07", label: "07/12", value: 80 },
  ],
  lowest: [
    { siteId: SITE, subdomain: "padaria-do-ze", score: 54, createdAt: "2026-12-09T10:00:00Z" },
  ],
  steps: [
    { step: "1", sites: 9, checks: [] },
    { step: "2", sites: 2, checks: [{ check: "overflow", count: 2 }] },
    { step: "3", sites: 1, checks: [{ check: "overflow", count: 1 }] },
    { step: "client", sites: 1, checks: [{ check: "promise", count: 1 }] },
    { step: "4", sites: 0, checks: [] },
  ],
  incidents: {
    byCheck: [
      { check: "overflow", count: 2 },
      { check: "hero-scrim-contrast", count: 2 },
      { check: "brand-color", count: 1 },
    ],
    latest: [
      {
        siteId: SITE,
        subdomain: "padaria-do-ze",
        createdAt: "2026-12-09T10:00:00Z",
        check: "overflow",
      },
    ],
    brand: { brandColor: 1, logoHeader: 0 },
    look: { heroExtraText: 0, heroScrimContrast: 2, footerFont: 0 },
  },
  variety: {
    directions: 36,
    heroes: 9,
    compositions: 31,
    fontPairs: 8,
    palettes: 29,
    structures: 30,
    arrangements: 12,
    pieces: 4,
  },
  learned: {
    rows: 2,
    up: [
      { ref: "hero-split-photo", weight: 1.4, suggested: 12, chosen: 5, redone: 1, approved: 3 },
    ],
    down: [
      { ref: "servicos-cards-3", weight: 0.7, suggested: 10, chosen: 0, redone: 4, approved: 0 },
    ],
    updatedAt: "2026-12-11T06:27:00Z",
  },
  evalRuns: [],
  capped: false,
};

const empty = {
  ...quality,
  reviews: 0,
  scored: 0,
  criteria: null,
  meanScore: null,
  belowBar: 0,
  escalated: 0,
  weekly: [],
  lowest: [],
  steps: [],
  incidents: {
    byCheck: [],
    latest: [],
    brand: { brandColor: 0, logoHeader: 0 },
    look: { heroExtraText: 0, heroScrimContrast: 0, footerFont: 0 },
  },
  variety: { ...quality.variety, directions: 0 },
  learned: { rows: 0, up: [], down: [], updatedAt: null },
};

async function open(page: Page, context: Parameters<typeof withSite>[0], answer: object) {
  await withSite(context, {
    site: siteRow("live", { subdomain: "padaria-do-ze", id: SITE }),
    draft: padaria,
    admin: true,
  });
  const asked: string[] = [];
  await page.route("**/api/admin/ai-quality*", (route) => {
    asked.push(new URL(route.request().url()).searchParams.get("dias") ?? "");
    return route.fulfill({ json: { days: 30, quality: answer } });
  });
  await page.goto("/admin/qualidade/ia");
  await expect(page.getByRole("heading", { level: 1, name: "IA e gosto" })).toBeVisible();
  return asked;
}

test("the team reads the critic's scores, incidents, variety and learned weights", async ({
  page,
  context,
}) => {
  const asked = await open(page, context, quality);
  for (const name of [
    "Notas visuais",
    "Incidentes da revisão",
    "Variedade",
    "Pesos aprendidos",
    "Avaliações do modelo",
  ]) {
    await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  }
  await expect(
    page
      .getByRole("navigation", { name: "Páginas desta seção" })
      .getByRole("link", { name: "IA e gosto" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("row", { name: /Ritmo/ })).toContainText("74 de 100");
  await expect(page.getByRole("link", { name: "padaria-do-ze" }).first()).toHaveAttribute(
    "href",
    `/admin/sites/${SITE}`,
  );
  await expect(page.getByRole("row", { name: /hero-split-photo/ })).toContainText("1,40");
  // E57 PR 6: the two brand checks, by name, and every check named beside its code.
  await expect(page.getByText("Cor da marca alterada").first()).toBeVisible();
  await expect(page.getByText("Logo com contraste ruim")).toBeVisible();
  // E58 PR 5: the hero and footer checks of E58, each a counter of held sites.
  await expect(
    page
      .locator("dl > div")
      .filter({ hasText: "Texto do topo sem contraste sobre a foto" })
      .locator("dd"),
  ).toHaveText("2");
  await expect(page.getByText("Topo com mais que nome, linha e botão")).toBeVisible();
  await expect(page.getByText("Rodapé com fonte diferente do site")).toBeVisible();
  await expect(
    page.getByRole("row", { name: /Conteúdo vazando da tela overflow/ }).first(),
  ).toContainText("2");
  await expect(page.getByText("Nenhuma avaliação ainda.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver as peças geradas" })).toHaveAttribute(
    "href",
    "/admin/catalogo#pecas",
  );
  await page.getByRole("button", { name: "7 dias" }).click();
  await expect.poll(() => asked.at(-1)).toBe("7");

  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(axe.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual(
    [],
  );
  expect(await findContrastIssues(page)).toEqual([]);
  expect(await findSmallTargets(page)).toEqual([]);
  await page.screenshot({
    path: `test-results/screens/admin-ia-gosto-${test.info().project.name}.png`,
    fullPage: true,
  });
});

test("an empty period says so in every section", async ({ page, context }) => {
  await open(page, context, empty);
  await expect(page.getByText("Nenhuma revisão com notas neste período.")).toBeVisible();
  await expect(page.getByText("Nenhum incidente neste período.")).toBeVisible();
  // The two brand counters show even with no incident (zero is an answer).
  await expect(page.getByText("Logo com contraste ruim")).toBeVisible();
  await expect(page.getByText("Rodapé com fonte diferente do site")).toBeVisible();
  await expect(page.getByText("Nenhuma direção neste período.")).toBeVisible();
  await expect(page.getByText("Os pesos ainda não foram calculados.")).toBeVisible();
  await expect(page.getByText("Nenhuma avaliação ainda.")).toBeVisible();
  await expect(page.getByText("NaN")).toHaveCount(0);
});
