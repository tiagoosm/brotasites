import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { padaria, SITE, siteRow, withSite } from "./support/supabase";
import { findSmallTargetsWhileScrolling } from "./support/targets";

// E51 part 3: the domain BrotaSites registers, on the page of a published site: names that can
// be registered now, the chosen one typed again to confirm, honest progress, other names after
// a failure, "Já tenho um domínio", and the Essencial plan's words. Simulated registrar.

const page_ = `/meus-sites/${SITE}`;
const live = () =>
  siteRow("live", {
    subdomain: "padaria-do-ze",
    approved_direction: "d0000000-0000-4000-8000-000000000000",
  });
// Screenshots for the PR (E51_SHOTS=<dir>): 390 px on the phone project, 1440 px on desktop.
const shotsDir = process.env.E51_SHOTS;
let shots: string | undefined;
test.beforeEach(async ({ page }, info) => {
  if (!shotsDir) return;
  const width = info.project.name === "mobile" ? 390 : 1440;
  await page.setViewportSize({ width, height: 900 });
  shots = `${shotsDir}/${width}`;
});

test("offers names, asks for the exact name, then shows the order's progress", async ({
  page,
  context,
}) => {
  const state = await withSite(context, {
    site: live(),
    draft: padaria,
    managed: { automated: true },
  });
  await page.goto(page_);
  const section = page.getByRole("region", { name: "Seu domínio" });
  await expect(section).toContainText("Incluído no seu plano");
  const names = section
    .getByRole("group", { name: "Escolha um nome disponível" })
    .getByRole("button");
  await expect(names).toHaveCount(4);
  if (shots) await section.screenshot({ path: `${shots}/sugestoes.png` });

  await section.getByRole("button", { name: /padariadoze\.com\.br/ }).click();
  const confirm = section.getByLabel("Digite padariadoze.com.br para confirmar");
  const register = section.getByRole("button", { name: "Registrar padariadoze.com.br" });
  await expect(section).toContainText("depois de registrado, o nome não pode ser trocado");
  await expect(section).toContainText("pendente de revisão jurídica");
  await expect(register).toBeDisabled();
  await confirm.fill("padariadoze.com");
  await expect(register).toBeDisabled();
  await confirm.fill("PadariaDoZe.com.br");
  await expect(register).toBeEnabled();
  if (shots) await section.screenshot({ path: `${shots}/confirmar.png` });
  await register.click();

  await expect(section.getByText("Em andamento", { exact: true })).toBeVisible();
  await expect(section.locator('[aria-current="step"]')).toContainText("Pedido confirmado");
  await expect(section).toContainText("Você não precisa fazer nada");
  expect(state.managed?.confirmed).toEqual({
    domain: "padariadoze.com.br",
    confirmedName: "padariadoze.com.br",
    confirm: true,
  });
  const axe = await new AxeBuilder({ page }).include("#dominio").analyze();
  expect(axe.violations).toEqual([]);
});

test("at launch, a confirmed order says the day the registration starts (E54)", async ({
  page,
  context,
}) => {
  await withSite(context, {
    site: live(),
    draft: padaria,
    managed: {
      automated: true,
      order: {
        domain: "padariadoze.com",
        step: "confirmed",
        slowRegistry: false,
        registersFrom: "2026-12-15T15:00:00Z",
      },
    },
  });
  await page.goto(page_);
  const section = page.getByRole("region", { name: "Seu domínio" });
  await expect(section.locator('[aria-current="step"]')).toContainText("Pedido confirmado");
  await expect(section).toContainText(
    "O registro começa em 15/12/2026, depois dos 7 dias de garantia",
  );
  await expect(section).toContainText("o site continua no endereço do BrotaSites");
  if (shots) await section.screenshot({ path: `${shots}/espera-garantia.png` });
});

test("a .com.br at the registry says it can take days; an active one opens", async ({
  page,
  context,
}) => {
  await withSite(context, {
    site: live(),
    draft: padaria,
    managed: {
      automated: true,
      order: { domain: "padariadoze.com.br", step: "registering", slowRegistry: true },
    },
  });
  await page.goto(page_);
  const section = page.getByRole("region", { name: "Seu domínio" });
  await expect(section.locator('[aria-current="step"]')).toContainText("Registro do domínio");
  await expect(section).toContainText("pode levar alguns dias");
  if (shots) await section.screenshot({ path: `${shots}/andamento.png` });

  await withSite(context, {
    site: live(),
    draft: padaria,
    managed: {
      automated: true,
      order: { domain: "padariadoze.com.br", step: "active", slowRegistry: false },
    },
  });
  await page.reload();
  await expect(section.getByText("No ar").first()).toBeVisible();
  await expect(section.getByRole("link", { name: "Abrir padariadoze.com.br" })).toHaveAttribute(
    "href",
    "https://padariadoze.com.br",
  );
  if (shots) await section.screenshot({ path: `${shots}/no-ar.png` });
});

test("after a failure, says nothing changed and offers other names; search finds more", async ({
  page,
  context,
}) => {
  await withSite(context, {
    site: live(),
    draft: padaria,
    managed: {
      automated: true,
      order: { domain: "padariadoze.com.br", step: "failed", slowRegistry: false },
    },
  });
  await page.goto(page_);
  const section = page.getByRole("region", { name: "Seu domínio" });
  await expect(section.getByRole("alert")).toContainText(
    "Não foi possível registrar padariadoze.com.br. Nada muda para você",
  );
  await section.getByLabel("Procurar outro nome").fill("paodoze");
  await section.getByRole("button", { name: "Procurar" }).click();
  await expect(section.getByRole("button", { name: /paodoze\.com\.br/ })).toBeVisible();
  if (shots) await section.screenshot({ path: `${shots}/falha.png` });
});

test("'Já tenho um domínio' leads to connecting it, and back", async ({ page, context }) => {
  await withSite(context, { site: live(), draft: padaria, managed: { automated: true } });
  await page.goto(page_);
  await page
    .getByRole("region", { name: "Seu domínio" })
    .getByRole("button", { name: "Conectar o meu domínio" })
    .click();
  const own = page.getByRole("region", { name: "Usar o seu próprio domínio" });
  await expect(own.getByLabel("Seu domínio")).toBeVisible();
  await own.getByRole("button", { name: "Prefiro um domínio novo, incluído no plano" }).click();
  await expect(page.getByRole("region", { name: "Seu domínio" })).toBeVisible();
});

test("the Essencial plan keeps the BrotaSites address, and nothing changes while registering is off", async ({
  page,
  context,
}) => {
  await withSite(context, {
    site: live(),
    draft: padaria,
    managed: { automated: true, included: false },
  });
  await page.goto(page_);
  await expect(page.getByRole("region", { name: "Seu domínio" })).toContainText(
    "Domínio próprio faz parte dos planos Completo e Premium",
  );
  if (shots)
    await page
      .getByRole("region", { name: "Seu domínio" })
      .screenshot({ path: `${shots}/essencial.png` });

  await withSite(context, { site: live(), draft: padaria });
  await page.reload();
  await expect(page.getByRole("region", { name: "Usar o seu próprio domínio" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Seu domínio" })).toHaveCount(0);
});

test("names and confirmation pass axe, with 44px targets and no sideways scroll at 360px", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await withSite(context, { site: live(), draft: padaria, managed: { automated: true } });
  await page.goto(page_);
  const section = page.getByRole("region", { name: "Seu domínio" });
  await expect(section.getByRole("button", { name: /padariadoze\.com\.br/ })).toBeVisible();
  for (const step of ["names", "confirm"]) {
    if (step === "confirm")
      await section.getByRole("button", { name: /padariadoze\.com\.br/ }).click();
    const axe = await new AxeBuilder({ page }).include("#dominio").analyze();
    expect(axe.violations, step).toEqual([]);
    expect(await findSmallTargetsWhileScrolling(page), step).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
});
