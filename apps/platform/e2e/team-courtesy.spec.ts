import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import {
  openFold,
  padaria,
  SITE,
  SUPABASE,
  signIn,
  siteRow,
  threeDirections,
  withSite,
} from "./support/supabase";

// E67: what someone on the team sees on their own sites, beside what a client sees. The rule and
// the refusals are in supabase/tests/team_courtesy.sql and api/sites/[id]/approve/route.test.ts.

const site = `/meus-sites/${SITE}`;
const chosen = { approved_direction: threeDirections[0]?.id, subdomain: "padaria-do-ze" };
const ready = {
  site: siteRow("awaiting_approval", chosen),
  draft: padaria,
  directions: threeDirections,
};
const redo = (page: Page) => page.getByRole("button", { name: "Nenhuma serviu: criar outras 3" });

test("the team redoes the directions as many times as it wants", async ({ page, context }) => {
  const state = await withSite(context, {
    site: siteRow("awaiting_direction_choice"),
    draft: padaria,
    directions: threeDirections,
    admin: true,
    quota: { used: 12, free: 3, availableAt: null, unlimited: true },
  });
  await page.goto(site);
  for (let round = 1; round <= 5; round++) {
    await expect(page.locator("#refazer-info")).toHaveText("Conta da equipe: peça quantas quiser.");
    await redo(page).click();
    await page.getByRole("button", { name: "Criar sem dizer o motivo" }).click();
    await expect
      .poll(() => state.api.filter((path) => path.endsWith("/directions")).length)
      .toBe(round);
    // The job finished: 3 others to choose from.
    state.site = siteRow("awaiting_direction_choice", { round });
    state.directions = threeDirections.map((direction) => ({ ...direction, round }));
    await expect(redo(page)).toBeEnabled({ timeout: 10_000 });
  }
});

test("the team publishes with no plan and no payment, then edits without a deadline", async ({
  page,
  context,
}) => {
  const state = await withSite(context, { ...ready, admin: true });
  await page.goto(`${site}/publicar`);
  const publish = page.getByRole("button", { name: "Publicar (cortesia da equipe)" });
  await expect(publish).toBeEnabled();
  await expect(page.getByRole("main").first()).not.toContainText(/pagamento|plano|R\$/i);
  // The label is longer than the client's: it wraps on a phone, never cut.
  expect(await publish.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await publish.click();
  await expect(page).toHaveURL(site);
  await expect(page.getByText("Estamos colocando o site no ar.")).toBeVisible();
  await expect(page.getByRole("main").first()).not.toContainText(/pagamento/i);

  // Online: no plan, no renewal, no countdown and the copy at once.
  state.site = siteRow("live", { ...chosen, published_at: "2025-01-10T10:00:00Z" });
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/mudanças incluídas/i)).toHaveCount(0);
  await expect(page.getByText("Plano e renovação")).toHaveCount(0);
  await page.goto(`${site}#baixar`);
  await expect(page.getByRole("button", { name: "Baixar o site (.zip)" })).toBeEnabled();
  await page.goto(`${site}#dominio`);
  await expect(page.getByText(/^O site fica em/)).toBeVisible();
  await openFold(page, "Tirar do ar ou excluir");
  await expect(page.getByText("Desistir da compra")).toHaveCount(0);
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  // A change goes through, as many times as wanted.
  state.draft = { ...padaria, edits: { pending: ["content"] } };
  for (let change = 1; change <= 3; change++) {
    await page.goto(site);
    await page.getByRole("button", { name: "Atualizar meu site" }).first().click();
    await expect
      .poll(() => state.rpc.filter((call) => call.name === "request_rebuild").length)
      .toBe(change);
    state.site = siteRow("live", { ...chosen, published_at: "2025-01-10T10:00:00Z" });
  }
});

test("a client still pays, with the plan and the limits as they were", async ({
  page,
  context,
}) => {
  const state = await withSite(context, ready);
  await page.goto(`${site}/publicar`);
  await expect(page.getByText(/cortesia/i)).toHaveCount(0);
  await page.getByRole("button", { name: "Aprovar e publicar" }).click();
  await expect(page).toHaveURL(/\/pagamento\?p=/);
  await expect(page.getByRole("heading", { level: 1, name: "Publicar o site" })).toBeVisible();
  expect(state.courtesy).toBeUndefined();

  state.site = siteRow("live", { ...chosen, published_at: "2025-01-10T10:00:00Z" });
  state.payments = [
    { amount_cents: 29700, paid_at: "2025-01-10T10:00:00Z", status: "paid", plan: "completo" },
  ];
  await page.goto(site);
  await expect(page.getByText(/As mudanças incluídas no plano Completo foram até/)).toBeVisible();
  await expect(page.getByText("Plano e renovação").first()).toBeVisible();
});

test("an old payment address takes the team back to the site", async ({
  page,
  context,
  request,
}) => {
  const user = { id: "c6700000-0000-4000-8000-000000000001", email: "equipe-e67@brotasites.test" };
  await signIn(context, { user });
  await request.post(`${SUPABASE}/__test/team`, { data: { userId: user.id } });
  await page.goto(`${site}/pagamento?p=11111111-1111-4111-8111-111111111111`);
  await expect(page).toHaveURL(site);
});
