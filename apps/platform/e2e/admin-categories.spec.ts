import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { findContrastIssues } from "./support/contrast";
import { padaria, SITE, siteRow, withSite } from "./support/supabase";
import { findSmallTargets } from "./support/targets";

// E56: "Categorias pedidas" lists what clients typed in "Não achei o meu", most asked first, and
// drafts the catalog row for a pull request. It never changes the catalog.

const groups = [
  {
    text: "Escola de capoeira",
    count: 4,
    confirmed: 3,
    confirmedCategory: "artes-marciais",
    result: {
      status: "found",
      categoryId: "artes-marciais",
      family: "education",
      risk: "low",
      source: "ai",
    },
    lastAt: "2026-12-10T10:00:00Z",
    snippet:
      '// categoryRows.education, perto de: Artes marciais (risco baixo)\n["escola-capoeira", "Escola de capoeira", "", "faixa|treino"],',
  },
  {
    text: "Casa de apostas",
    count: 1,
    confirmed: 0,
    confirmedCategory: null,
    result: { status: "blocked", topic: "apostas e jogos de azar", source: "rules" },
    lastAt: "2026-12-09T10:00:00Z",
    snippet: null,
  },
];

test("the team sees the requested categories and drafts a catalog row", async ({
  page,
  context,
}) => {
  await withSite(context, {
    site: siteRow("live", { subdomain: "padaria-do-ze", id: SITE }),
    draft: padaria,
    admin: true,
  });
  const asked: string[] = [];
  await page.route("**/api/admin/categories*", (route) => {
    asked.push(new URL(route.request().url()).searchParams.get("dias") ?? "");
    return route.fulfill({ json: { days: 30, groups } });
  });
  await page.goto("/admin/categorias");
  await expect(page.getByRole("heading", { level: 1, name: "Categorias pedidas" })).toBeVisible();
  const row = page.getByRole("row", { name: /Escola de capoeira/ });
  await expect(row).toContainText("Artes marciais · Educação e aulas (IA)");
  await expect(page.getByRole("row", { name: /Casa de apostas/ })).toContainText(
    "Bloqueado (apostas e jogos de azar)",
  );
  await expect(page.getByRole("button", { name: "Gerar trecho" })).toHaveCount(1);
  await page.getByRole("button", { name: "Gerar trecho" }).click();
  await expect(page.locator("pre")).toContainText('["escola-capoeira", "Escola de capoeira"');
  await page.getByRole("button", { name: "7 dias" }).click();
  await expect.poll(() => asked.at(-1)).toBe("7");

  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(axe.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual(
    [],
  );
  expect(await findContrastIssues(page)).toEqual([]);
  expect(await findSmallTargets(page)).toEqual([]);
  await page.screenshot({
    path: `test-results/screens/admin-categorias-${test.info().project.name}.png`,
    fullPage: true,
  });
});
