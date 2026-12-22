import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { padaria, SITE, siteRow, withSite } from "./support/supabase";

// E54 PR 2: the site page's "Hospedagem" block. The window, the dates and the price come from
// GET /api/sites/:id/renewal (answered here); paying opens Stripe's page at the address the
// server gave (a stand-in here). Nothing reaches Stripe.

const page_ = `/meus-sites/${SITE}`;
const CHECKOUT = "https://checkout.stripe.com/c/pay/cs_test_renewal";
const RENEWAL_PAYMENT = "5a5a5a5a-5a5a-4a5a-8a5a-5a5a5a5a5a5a";
const published = (status: string, extra = {}) =>
  siteRow(status, {
    subdomain: "padaria-do-ze",
    approved_direction: "d0000000-0000-4000-8000-000000000000",
    ...extra,
  });
const paid = [
  { amount_cents: 29700, paid_at: "2026-01-10T12:00:00Z", status: "paid", plan: "completo" },
];
const base = { coveredUntil: "2027-01-10T12:00:00.000Z", priceCents: 14900, planName: "Completo" };
const open = {
  ...base,
  state: "open",
  coversFrom: "2027-01-10T12:00:00.000Z",
  coversUntil: "2028-01-10T12:00:00.000Z",
  graceEndsAt: "2027-02-09T12:00:00.000Z",
};

// Screenshots for the PR (E54_SHOTS=<dir>): 390 px on the phone project, 1440 px on desktop.
const shotsDir = process.env.E54_SHOTS;
let shots: string | undefined;
test.beforeEach(async ({ page, context }, info) => {
  await context.route(/^https:\/\/checkout\.stripe\.com\//, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Stripe (simulado)</title>",
    }),
  );
  if (!shotsDir) return;
  const width = info.project.name === "mobile" ? 390 : 1440;
  await page.setViewportSize({ width, height: 900 });
  shots = `${shotsDir}/${width}`;
});

const block = (page: import("@playwright/test").Page) => page.locator("#renovacao");

test("before the window: until when it is paid, when renewing opens, no button", async ({
  page,
  context,
}) => {
  await withSite(context, {
    site: published("live"),
    draft: padaria,
    payments: paid,
    renewal: { ...base, state: "too_early", opensAt: "2026-11-11T12:00:00.000Z" },
  });
  await page.goto(`${page_}#renovacao`);
  await expect(block(page)).toContainText("Hospedagem paga até 10/01/2027");
  await expect(block(page)).toContainText("A renovação abre em 11/11/2026");
  await expect(block(page).getByRole("button")).toHaveCount(0);
  if (shots) await block(page).screenshot({ path: `${shots}-antes.png` });
});

test("in the window: Renovar opens Stripe at the address the server gave", async ({
  page,
  context,
}) => {
  const state = await withSite(context, {
    site: published("live"),
    draft: padaria,
    payments: paid,
    renewal: open,
    renewalCheckoutUrl: CHECKOUT,
  });
  await page.goto(`${page_}#renovacao`);
  await expect(block(page)).toContainText("A hospedagem termina em 10/01/2027");
  await expect(block(page)).toContainText("fica no ar até 10/01/2028");
  if (shots) await block(page).screenshot({ path: `${shots}-aberta.png` });
  const results = await new AxeBuilder({ page }).include("#renovacao").analyze();
  expect(results.violations).toEqual([]);
  await block(page)
    .getByRole("button", { name: /Renovar por R\$\s149/ })
    .click();
  await expect(page).toHaveURL(CHECKOUT);
  expect(state.api.some((call) => call.includes(`/api/sites/${SITE}/renewal/checkout`))).toBe(true);
});

test("in grace: the urgent block with the renew button", async ({ page, context }) => {
  await withSite(context, {
    site: published("grace"),
    draft: padaria,
    payments: paid,
    renewal: open,
  });
  await page.goto(`${page_}#renovacao`);
  await expect(block(page)).toContainText("A hospedagem terminou em 10/01/2027");
  await expect(block(page)).toContainText("continua no ar até 09/02/2027");
  await expect(block(page).getByRole("button", { name: /Renovar por/ })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}-carencia.png`, fullPage: true });
  const results = await new AxeBuilder({ page }).include("#renovacao").analyze();
  expect(results.violations).toEqual([]);
});

test("just renewed: Desistir da renovação asks first, then shows the request (E55)", async ({
  page,
  context,
}) => {
  const state = await withSite(context, {
    site: published("live"),
    draft: padaria,
    payments: paid,
    renewal: {
      ...base,
      coveredUntil: "2028-01-10T12:00:00.000Z",
      state: "too_early",
      opensAt: "2027-11-11T12:00:00.000Z",
      withdrawal: { state: "available", until: "2026-12-12T15:00:00.000Z", amountCents: 14900 },
    },
  });
  await page.goto(`${page_}#renovacao`);
  await expect(block(page)).toContainText("Mudou de ideia? Até 12/12/2026");
  if (shots) await block(page).screenshot({ path: `${shots}-desistir.png` });
  await block(page).getByRole("button", { name: "Desistir da renovação" }).click();
  await expect(block(page)).toContainText("O site continua no ar");
  if (shots) await block(page).screenshot({ path: `${shots}-desistir-confirmar.png` });
  let results = await new AxeBuilder({ page }).include("#renovacao").analyze();
  expect(results.violations).toEqual([]);
  // Going back sends nothing.
  await block(page).getByRole("button", { name: "Voltar" }).click();
  expect(state.api.some((call) => call.includes("/renewal/withdraw"))).toBe(false);
  await block(page).getByRole("button", { name: "Desistir da renovação" }).click();
  await block(page)
    .getByRole("button", { name: /Sim, desistir e receber R\$\s149/ })
    .click();
  await expect(block(page)).toContainText("Desistência da renovação recebida em 08/12/2026");
  await expect(block(page).getByRole("button", { name: /Desistir/ })).toHaveCount(0);
  if (shots) await block(page).screenshot({ path: `${shots}-desistencia-recebida.png` });
  results = await new AxeBuilder({ page }).include("#renovacao").analyze();
  expect(results.violations).toEqual([]);
});

test("taken offline by the owner after renewing: the withdrawal stays on the page (E55)", async ({
  page,
  context,
}) => {
  await withSite(context, {
    site: published("offline", { offline_by: "owner" }),
    draft: padaria,
    payments: paid,
    renewal: {
      ...base,
      coveredUntil: "2028-01-10T12:00:00.000Z",
      state: "too_early",
      opensAt: "2027-11-11T12:00:00.000Z",
      withdrawal: {
        state: "available",
        until: "2026-12-12T15:00:00.000Z",
        amountCents: 14900,
        previousEnd: "2027-01-10T12:00:00.000Z",
        graceEndsAt: "2027-02-09T12:00:00.000Z",
        afterRefund: "online",
      },
    },
  });
  await page.goto(`${page_}#renovacao`);
  await expect(block(page).getByRole("heading", { name: "Renovação" })).toBeVisible();
  await expect(block(page).getByRole("button", { name: "Desistir da renovação" })).toBeVisible();
  await expect(block(page).getByRole("button", { name: /Renovar/ })).toHaveCount(0);
  const results = await new AxeBuilder({ page }).include("#renovacao").analyze();
  expect(results.violations).toEqual([]);
});

test("offline without renewal: says the time is over, nothing to buy", async ({
  page,
  context,
}) => {
  await withSite(context, {
    site: published("offline", { offline_by: "system" }),
    draft: padaria,
    payments: paid,
    renewal: { ...base, state: "too_late" },
  });
  await page.goto(`${page_}#renovacao`);
  await expect(block(page)).toContainText("O prazo para renovar terminou");
  await expect(block(page).getByRole("button")).toHaveCount(0);
  if (shots) await block(page).screenshot({ path: `${shots}-encerrada.png` });
});

test("back from Stripe: cancelled says nothing was charged; ok follows the payment row", async ({
  page,
  context,
}) => {
  await withSite(context, {
    site: published("grace"),
    draft: padaria,
    payments: [{ amount_cents: 14900, paid_at: null, status: "pending", plan: "completo" }],
    renewal: open,
  });
  await page.goto(`${page_}?p=${RENEWAL_PAYMENT}&volta=cancelado`);
  await expect(block(page).getByRole("status")).toHaveText(
    "O pagamento não foi concluído. Nada foi cobrado.",
  );
  await page.goto(`${page_}?p=${RENEWAL_PAYMENT}&volta=ok`);
  await expect(block(page).getByRole("status")).toContainText("estamos confirmando");
  // While it confirms, no second "Renovar" to click.
  await expect(block(page).getByRole("button")).toHaveCount(0);
  if (shots) await block(page).screenshot({ path: `${shots}-confirmando.png` });
});
