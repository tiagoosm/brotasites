import AxeBuilder from "@axe-core/playwright";
import { clientFixMessage, REVIEW_INCIDENT_MESSAGE } from "@brotasites/schema/job-error";
import { expect, test } from "@playwright/test";
import { findContrastIssues } from "./support/contrast";
import { allSteps, padaria, SITE, siteRow, withSite } from "./support/supabase";
import { findSmallTargets } from "./support/targets";

// E56 PR 3, E64: no person reviews a site before the client. When
// the review cascade cannot finish a site, the client reads "estamos finalizando" (no retry, no
// problem badge) and the team finishes it. Released sites with a low reviewer score are listed
// for optional sampling.

const SHOTS = process.env.E2E_SCREENSHOTS;

const finishing = {
  site: siteRow("needs_attention", {
    status_message: REVIEW_INCIDENT_MESSAGE,
    approved_direction: "d0000000-0000-4000-8000-000000000001",
  }),
  draft: padaria,
  completed: allSteps,
  events: [
    {
      id: 7,
      kind: "review_needs_attention",
      message: REVIEW_INCIDENT_MESSAGE,
      created_at: "2026-12-10T10:00:00Z",
    },
  ],
};

for (const viewport of [
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 900 },
]) {
  test(`the client sees 'Finalizando' and no retry when the cascade opened an incident (${viewport.name})`, async ({
    page,
    context,
  }) => {
    await page.setViewportSize(viewport);
    await withSite(context, finishing);
    await page.goto(`/meus-sites/${SITE}`);
    const status = page.getByRole("status").first();
    await expect(status).toContainText("Finalizando o seu site");
    await expect(status).toContainText("Estamos finalizando o seu site");
    await expect(page.getByRole("button", { name: "Tentar de novo" })).toHaveCount(0);
    await expect(page.getByText("Nossa equipe está finalizando o site.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Mudar$/ })).toHaveCount(0);
    await expect(page.getByText("Precisa de atenção")).toHaveCount(0);
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toEqual([]);
    expect(await findContrastIssues(page)).toEqual([]);
    expect(await findSmallTargets(page)).toEqual([]);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/finalizando-${viewport.name}.png` });
    // The card in the list says "Finalizando" too (lib/dashboard.test.ts).
  });
}

test("the client reads what to change when the problem is in their own answers (E64)", async ({
  page,
  context,
}) => {
  const message = clientFixMessage(["troque “resultado garantido” nos seus textos."]);
  await withSite(context, {
    ...finishing,
    site: siteRow("needs_attention", {
      status_message: message,
      approved_direction: "d0000000-0000-4000-8000-000000000001",
    }),
    events: [],
  });
  await page.goto(`/meus-sites/${SITE}`);
  const status = page.getByRole("status").first();
  await expect(status).toContainText("Falta um ajuste seu");
  await expect(status).toContainText("resultado garantido");
  await expect(page.getByRole("button", { name: "Tentar de novo" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Mudar$/ }).first()).toBeVisible();
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/ajuste-seu.png` });
});

test("the review queue lists released sites for optional sampling", async ({ page, context }) => {
  await withSite(context, {
    site: siteRow("awaiting_approval", { subdomain: "padaria-do-ze" }),
    draft: padaria,
    admin: true,
  });
  await page.route("**/api/admin/queue/sample", (route) =>
    route.fulfill({
      json: [
        {
          siteId: SITE,
          name: "Padaria do Zé",
          status: "awaiting_approval",
          agentScore: 48,
          stage: 1,
          notes: ["O título soa genérico."],
          at: "2026-12-10T10:00:00Z",
        },
      ],
    }),
  );
  await page.goto("/admin/revisao");
  const tab = page.getByRole("tab", { name: /Amostragem/ });
  await expect(tab).toContainText("1");
  await tab.click();
  await expect(page.getByText(/Olhar é opcional: nada aqui segura um site/)).toBeVisible();
  const item = page.getByRole("link", { name: /Padaria do Zé/ });
  await expect(item).toContainText("Nota 48");
  await expect(item).toContainText("O título soa genérico.");
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
  expect(await findContrastIssues(page)).toEqual([]);
  if (SHOTS) {
    for (const [name, width] of [
      ["mobile", 390],
      ["desktop", 1280],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: `${SHOTS}/amostragem-${name}.png` });
    }
  }
  await item.click();
  await expect(page).toHaveURL(new RegExp(`/admin/sites/${SITE}$`));
});
