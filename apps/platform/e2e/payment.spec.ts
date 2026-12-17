import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { shownPrice } from "./support/prices";
import { PAYMENT, SITE, withSite } from "./support/supabase";

// The payment screen with Stripe (E53 PR 3), on the build run with PAYMENTS_MODE=stripe and
// fake keys. The browser's calls to the checkout and Pix routes are answered here, and Stripe's
// pages are stand-ins: nothing reaches Stripe. Only the payment row (what the webhook writes, on
// the server) ever changes what the screen says.

const PAY = "http://localhost:3102";
const screen = `${PAY}/meus-sites/${SITE}/pagamento?p=${PAYMENT}`;
const CHECKOUT = "https://checkout.stripe.com/c/pay/cs_test_e2e";
const PIX = "https://payments.stripe.com/pix/instructions/e2e";

/** The screen's one live region (the loading skeleton has a status role of its own). */
const live = (page: Page) => page.locator('p[role="status"][aria-live="polite"]');

const finished = { paymentRow: { provider: "stripe" } };

test.beforeEach(async ({ context }) => {
  // Stand-ins for Stripe's pages: reached only by the address the server route answered.
  await context.route(/^https:\/\/(checkout|payments)\.stripe\.com\//, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Stripe (simulado)</title><h1>Stripe (simulado)</h1>",
    }),
  );
});

test("Pagar opens Stripe's Checkout at the address the server gave; no test button", async ({
  page,
  context,
}) => {
  const state = await withSite(context, { ...finished, checkoutUrl: CHECKOUT });
  await page.goto(screen);
  await expect(page.getByRole("heading", { level: 1, name: "Publicar o site" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Simular pagamento aprovado" })).toHaveCount(0);
  await expect(page.getByText("Ambiente de teste")).toHaveCount(0);
  await expect(page.getByText(/página segura da Stripe/)).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Termos de uso" })).toHaveAttribute(
    "href",
    "/termos#preco",
  );
  await page.getByRole("button", { name: `Pagar ${shownPrice("completo")}` }).click();
  await expect(page).toHaveURL(CHECKOUT);
  expect(state.api).toContain(`/api/payments/${PAYMENT}/checkout`);
});

test("coming back with volta=ok shows only what the row says: confirming, then paid", async ({
  page,
  context,
}) => {
  const state = await withSite(context, finished);
  await page.goto(`${screen}&volta=ok`);
  await expect(page.getByRole("heading", { name: "Confirmando o pagamento" })).toBeVisible();
  // The return address alone never makes it paid: still confirming after a few reads.
  await page.waitForTimeout(5000);
  await expect(page.getByRole("heading", { name: "Confirmando o pagamento" })).toBeVisible();
  await expect(page.getByText("Pagamento confirmado")).toHaveCount(0);
  // The webhook marks it paid on the server: the screen follows by itself.
  state.paymentRow = { ...state.paymentRow, status: "paid" };
  await expect(page.getByRole("heading", { name: "Pagamento confirmado" })).toBeVisible({
    timeout: 10_000,
  });
  // Said by the one live region that was there from the start.
  await expect(live(page)).toHaveText("Pagamento confirmado.");
  await expect(page.getByRole("link", { name: "Ir para o site" })).toHaveAttribute(
    "href",
    `/meus-sites/${SITE}`,
  );
});

test("a waiting Pix shows until when, gives the code again and follows the payment", async ({
  page,
  context,
}) => {
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const state = await withSite(context, {
    paymentRow: { provider: "stripe", method: "pix", expires_at: expiresAt },
    pixUrl: PIX,
  });
  await page.goto(screen);
  await expect(page.getByRole("heading", { name: "Falta pagar o código Pix" })).toBeVisible();
  await expect(live(page)).toHaveText("Falta pagar o código Pix.");
  await expect(page.getByText(/Pague o código Pix até .* \(horário de Brasília\)/)).toBeVisible();
  // No plan switch while a Pix waits.
  await expect(page.getByRole("radio")).toHaveCount(0);
  state.paymentRow = { ...state.paymentRow, status: "paid" };
  await expect(page.getByRole("heading", { name: "Pagamento confirmado" })).toBeVisible({
    timeout: 10_000,
  });
  // Opening the code again (a fresh page, the Pix still waiting).
  state.paymentRow = { provider: "stripe", method: "pix", expires_at: expiresAt };
  await page.goto(screen);
  await page.getByRole("button", { name: "Ver o código Pix" }).click();
  await expect(page).toHaveURL(PIX);
});

test("an expired Pix offers to try again; nothing was charged", async ({ page, context }) => {
  await withSite(context, {
    paymentRow: { provider: "stripe", failure_reason: "pix_expired" },
    checkoutUrl: CHECKOUT,
  });
  await page.goto(`${screen}&volta=ok`);
  await expect(live(page)).toContainText("O Pix venceu");
  await expect(page.getByText(/passou do prazo sem pagamento, e nada foi cobrado/)).toBeVisible();
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page).toHaveURL(CHECKOUT);
});

test("coming back without paying says nothing was charged", async ({ page, context }) => {
  await withSite(context, finished);
  await page.goto(`${screen}&volta=cancelado`);
  await expect(live(page)).toContainText("Você voltou sem pagar");
  await expect(page.getByRole("button", { name: `Pagar ${shownPrice("completo")}` })).toBeEnabled();
});

test("a refused checkout shows the server's reason and reads the row again", async ({
  page,
  context,
}) => {
  const state = await withSite(context, finished);
  await page.goto(screen);
  await expect(page.getByRole("button", { name: `Pagar ${shownPrice("completo")}` })).toBeEnabled();
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  state.paymentRow = { provider: "stripe", method: "pix", expires_at: expiresAt };
  await page.getByRole("button", { name: `Pagar ${shownPrice("completo")}` }).click();
  await expect(page.getByRole("heading", { name: "Falta pagar o código Pix" })).toBeVisible();
});

test("a test payment opened before Stripe asks to approve again", async ({ page, context }) => {
  await withSite(context, { paymentRow: { provider: "stub" } });
  await page.goto(screen);
  await expect(
    page.getByRole("heading", { name: "Este pagamento precisa ser aberto de novo" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Simular|Pagar/ })).toHaveCount(0);
});

for (const [name, row, query] of [
  ["ready", { provider: "stripe" }, ""],
  ["confirming", { provider: "stripe" }, "&volta=ok"],
  [
    "pix",
    {
      provider: "stripe",
      method: "pix",
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    },
    "",
  ],
] as const) {
  test(`the ${name} state passes axe, keeps 44px targets and never scrolls sideways`, async ({
    page,
    context,
  }) => {
    await withSite(context, { paymentRow: row });
    await page.goto(`${screen}${query}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const result = await new AxeBuilder({ page }).include("main").analyze();
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    // Buttons and links standing alone; a link inside a sentence is exempt (WCAG 2.5.8), and
    // .touch-target widens its hit area to 44px with a pseudo-element (globals.css).
    for (const target of await page
      .locator("main button, main a:not(p a):not(.touch-target)")
      .all()) {
      const box = await target.boundingBox();
      if (box) expect(box.height, await target.innerText()).toBeGreaterThanOrEqual(44);
    }
  });
}
