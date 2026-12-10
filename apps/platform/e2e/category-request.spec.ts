import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { findContrastIssues } from "./support/contrast";
import { SITE, withSite } from "./support/supabase";
import { findSmallTargets } from "./support/targets";

// E56 (docs/categories.md): the search understands synonyms and shows the family; "Não achei o
// meu" turns the client's own words into a type, which they confirm, and keeps those words.

test("a synonym finds the type and the family shows next to it", async ({ page, context }) => {
  await withSite(context);
  await page.goto(`/criar/${SITE}/negocio`);
  await page.getByLabel("Tipo de negócio").fill("jiujitsu");
  const result = page.getByRole("radio", { name: /Jiu-jitsu/ });
  await expect(result).toHaveCount(1);
  await page.locator("label", { has: page.getByText("Jiu-jitsu", { exact: true }) }).click();
  await expect(page.getByText(/Na mesma família:/)).toBeVisible();
});

test("'Não achei o meu' asks, waits, and keeps the client's words", async ({ page, context }) => {
  const state = await withSite(context);
  let polls = 0;
  const confirmed: unknown[] = [];
  await page.route("**/api/sites/*/categoria*", async (route) => {
    const request = route.request();
    if (request.method() === "GET") {
      polls++;
      return route.fulfill({
        json: {
          requestId: "22222222-2222-4222-8222-222222222222",
          state: "done",
          result: {
            status: "found",
            categoryId: "artes-marciais",
            family: "education",
            risk: "low",
            source: "ai",
          },
        },
      });
    }
    const body = request.postDataJSON() as Record<string, unknown>;
    if ("requestId" in body) {
      confirmed.push(body);
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({
      json: { requestId: "22222222-2222-4222-8222-222222222222", state: "pending" },
    });
  });
  await page.goto(`/criar/${SITE}/negocio`);
  await page.getByRole("button", { name: "Não achei o meu" }).click();
  await expect(page.getByLabel("Que tipo de negócio é o seu?")).toBeFocused();
  await page.getByLabel("Que tipo de negócio é o seu?").fill("Escola de capoeira");
  await page.getByRole("button", { name: "Procurar" }).click();
  await expect(page.getByText(/Entendi como:/)).toBeVisible();
  expect(polls).toBeGreaterThan(0);
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  expect(await findContrastIssues(page)).toEqual([]);
  expect(await findSmallTargets(page)).toEqual([]);
  await page
    .getByRole("region", { name: "Conte com as suas palavras" })
    .screenshot({ path: `test-results/screens/nao-achei-${test.info().project.name}.png` });
  await page.getByRole("button", { name: "Está certo" }).click();
  await expect(page.getByLabel("Tipo de negócio")).toBeFocused();
  await expect(page.getByText("Escola de capoeira", { exact: true })).toBeVisible();
  await expect.poll(() => confirmed.length).toBe(1);
  await expect
    .poll(() => state.saved.at(-1))
    .toMatchObject({
      draft: { business: { category: "artes-marciais", categoryLabel: "Escola de capoeira" } },
    });
});

test("a blocked topic is refused in the panel", async ({ page, context }) => {
  await withSite(context);
  await page.route("**/api/sites/*/categoria*", (route) =>
    route.fulfill({
      json: {
        state: "done",
        result: { status: "blocked", topic: "apostas e jogos de azar", source: "rules" },
      },
    }),
  );
  await page.goto(`/criar/${SITE}/negocio`);
  await page.getByRole("button", { name: "Não achei o meu" }).click();
  await page.getByLabel("Que tipo de negócio é o seu?").fill("Casa de apostas");
  await page.getByRole("button", { name: "Procurar" }).click();
  await expect(page.getByText("Não atendemos negócios de apostas e jogos de azar.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Está certo" })).toHaveCount(0);
});
