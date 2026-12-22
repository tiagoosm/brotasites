import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { type FakeManaged, padaria, SITE, siteRow, withSite } from "./support/supabase";
import { findSmallTargetsWhileScrolling } from "./support/targets";

// The plan's domain on the page of a published site (E51), the only way to have one since E59:
// the client types a name and sees whether it is free, picks it, types it again to confirm, and
// follows the wait (the date, the site already live) and the progress. Simulated registrar.

const page_ = `/meus-sites/${SITE}`;
const live = () =>
  siteRow("live", {
    subdomain: "padaria-do-ze",
    approved_direction: "d0000000-0000-4000-8000-000000000000",
  });
const area = (page: Page) => page.getByRole("region", { name: "Seu domínio" });
// Screenshots for the PR (E59_SHOTS=<dir>): 360 px on the phone project, 1280 px on desktop.
const shotsDir = process.env.E59_SHOTS;
let width = 0;
test.beforeEach(async ({ page }, info) => {
  if (!shotsDir) return;
  width = info.project.name === "mobile" ? 360 : 1280;
  await page.setViewportSize({ width, height: 900 });
});
const shot = async (page: Page, name: string) => {
  if (shotsDir) await area(page).screenshot({ path: `${shotsDir}/${name}-${width}.png` });
};

test("the client types a name, sees it is free, confirms it and follows the wait", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  // The fake API has no answer for this site's renewal: that 404 is the test's, not the page's.
  const mocked = /\/renewal$/;
  page.on("console", (message) => {
    const { url } = message.location();
    if (message.type() === "error" && !mocked.test(url)) errors.push(`${message.text()} ${url}`);
  });
  const state = await withSite(context, {
    site: live(),
    draft: padaria,
    managed: { automated: true, registersFrom: "2026-12-29T15:00:00Z" },
  });
  await page.goto(`${page_}#dominio`);
  const section = area(page);
  await expect(section).toContainText("Incluído no seu plano");
  await expect(
    section.getByRole("group", { name: "Nomes livres para o seu negócio" }).getByRole("button"),
  ).toHaveCount(3);
  await expect(section).not.toContainText(/conectar/i);
  await shot(page, "dominio-escolher");

  await section.getByLabel("Que nome você quer?").fill("Pão Quente");
  await section.getByRole("button", { name: "Ver se está livre" }).click();
  await expect(section.getByRole("status")).toContainText("paoquente.com está livre.");
  await shot(page, "dominio-livre");
  await section.getByRole("button", { name: "paoquente.com Escolher" }).click();
  await expect(section.getByRole("heading", { name: "Confirme o domínio" })).toBeFocused();
  await section.getByRole("button", { name: "Escolher outro" }).click();
  await expect(section.getByLabel("Que nome você quer?")).toBeFocused();
  await section.getByRole("button", { name: "padariaze.com Escolher" }).waitFor();
  await section.getByLabel("Que nome você quer?").fill("paoquente");
  await section.getByRole("button", { name: "Ver se está livre" }).click();
  await section.getByRole("button", { name: "paoquente.com Escolher" }).click();

  const register = section.getByRole("button", { name: "Pedir este domínio" });
  await expect(section).toContainText("depois do pedido, o nome não pode ser trocado");
  await expect(section).toContainText("O registro começa depois dos 7 dias de garantia");
  await expect(register).toBeDisabled();
  await section.getByLabel("Digite paoquente.com para confirmar").fill("paoquente");
  await expect(register).toBeDisabled();
  await section.getByLabel("Digite paoquente.com para confirmar").fill("PaoQuente.com");
  await shot(page, "dominio-confirmar");
  await register.click();

  await expect(section.locator('[aria-current="step"]')).toContainText("Pedido confirmado");
  await expect(section.getByRole("heading", { name: "Seu domínio" })).toBeFocused();
  await expect(section).toContainText("O registro começa em 29/12/2026");
  await expect(section).toContainText("Até lá o nome não fica reservado");
  await expect(section.getByRole("link", { name: /padaria-do-ze/ })).toHaveAttribute(
    "href",
    /^https:\/\/padaria-do-ze\./,
  );
  await expect(section).toContainText("Seu site já está no ar em");
  await shot(page, "dominio-espera");
  expect(state.managed?.confirmed).toEqual({
    domain: "paoquente.com",
    confirmedName: "paoquente.com",
    confirm: true,
  });
  const axe = await new AxeBuilder({ page }).include("#dominio").analyze();
  expect(axe.violations).toEqual([]);
  expect(errors).toEqual([]);
});

test("a taken, refused or empty name says why, and other names stay on offer", async ({
  page,
  context,
}) => {
  await withSite(context, { site: live(), draft: padaria, managed: { automated: true } });
  await page.goto(`${page_}#dominio`);
  const section = area(page);
  const search = async (name: string) => {
    await section.getByLabel("Que nome você quer?").fill(name);
    await section.getByRole("button", { name: "Ver se está livre" }).click();
  };
  await search("ocupado.com.br");
  await expect(section.getByRole("status")).toContainText("ocupado.com já tem dono");
  await expect(section.getByRole("group", { name: "Outros nomes livres" })).toBeVisible();
  await shot(page, "dominio-ocupado");
  await search("brotasites-ze");
  await expect(section.getByRole("status")).toContainText("Escolha um nome sem “brotasites”");
  await search("banco-do-ze");
  await expect(section.getByRole("status")).toContainText("não pode ser registrado");
  await search("!!!");
  await expect(section.getByRole("status")).toContainText("Use letras, números e hífen");
  await expect(section.getByRole("button", { name: /Escolher/ })).toHaveCount(3);
});

test("with the registrar not answering, says so and tries again, never 'no names'", async ({
  page,
  context,
}) => {
  const state = await withSite(context, {
    site: live(),
    draft: padaria,
    managed: { automated: true, searchDown: true },
  });
  await page.goto(`${page_}#dominio`);
  const section = area(page);
  await expect(section.getByRole("alert")).toContainText("Não foi possível verificar o domínio");
  await expect(section).not.toContainText("Não achamos");
  if (state.managed) state.managed.searchDown = false;
  await section.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(section.getByRole("button", { name: /padariadoze\.com/ })).toBeVisible();
});

test("an active domain opens; its progress shows even with new registrations paused", async ({
  page,
  context,
}) => {
  await withSite(context, {
    site: live(),
    draft: padaria,
    managed: {
      automated: false,
      order: { domain: "padariadoze.com", step: "active", slowRegistry: false },
    },
  });
  await page.goto(`${page_}#dominio`);
  await expect(area(page).getByText("No ar").first()).toBeVisible();
  await expect(area(page).getByRole("link", { name: "Abrir padariadoze.com" })).toHaveAttribute(
    "href",
    "https://padariadoze.com",
  );
  await shot(page, "dominio-no-ar");
});

test("after a failure, says nothing changed and offers other names", async ({ page, context }) => {
  await withSite(context, {
    site: live(),
    draft: padaria,
    managed: {
      automated: true,
      order: { domain: "paodoze.com", step: "failed", slowRegistry: false },
    },
  });
  await page.goto(`${page_}#dominio`);
  await expect(area(page).getByRole("alert")).toContainText(
    "Não foi possível registrar paodoze.com. Nada muda para você",
  );
  await expect(area(page).getByRole("button", { name: /Escolher/ })).toHaveCount(3);
  await shot(page, "dominio-falha");
});

test("Essencial, a paused registrar and a domain connected before each say it plainly", async ({
  page,
  context,
}) => {
  const show = async (managed: FakeManaged) => {
    await withSite(context, { site: live(), draft: padaria, managed });
    await page.goto(`${page_}#dominio`);
    await page.reload();
  };
  await show({ automated: true, included: false });
  await expect(area(page)).toContainText("faz parte dos planos Completo e Premium");
  await expect(area(page)).not.toContainText("Incluído no seu plano");
  await show({ automated: false, included: false });
  await expect(area(page)).toContainText("O seu site fica no endereço do BrotaSites");
  await expect(area(page)).not.toContainText("Completo");
  const waiting = { domain: "paodoze.com", step: "confirmed", slowRegistry: false };
  await show({ automated: false, order: { ...waiting, registersFrom: "2026-12-29T15:00:00Z" } });
  await expect(area(page)).toContainText("O seu pedido está guardado");
  await expect(area(page)).not.toContainText("29/12/2026");
  await show({ automated: false, order: { ...waiting, step: "failed" } });
  await expect(area(page)).toContainText("Não foi possível registrar paodoze.com");
  await expect(area(page)).not.toContainText("abaixo");
  await show({ automated: false });
  await expect(area(page)).not.toContainText("Incluído no seu plano");
  await expect(area(page)).toContainText("O registro de domínios está parado agora");
  await expect(area(page).getByRole("textbox")).toHaveCount(0);
  await shot(page, "dominio-parado");
  await show({ automated: true, connected: "www.padariadoze.com.br" });
  await expect(area(page)).toContainText("www.padariadoze.com.br está ligado a este site");
  await expect(area(page).getByRole("textbox")).toHaveCount(0);
});

test("choosing and confirming pass axe, with 44px targets and no sideways scroll at 360px", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await withSite(context, { site: live(), draft: padaria, managed: { automated: true } });
  await page.goto(`${page_}#dominio`);
  const name = area(page).getByRole("button", { name: /padariadoze\.com/ });
  await expect(name).toBeVisible();
  for (const step of ["names", "confirm"]) {
    if (step === "confirm") await name.click();
    const axe = await new AxeBuilder({ page }).include("#dominio").analyze();
    expect(axe.violations, step).toEqual([]);
    expect(await findSmallTargetsWhileScrolling(page), step).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
});
