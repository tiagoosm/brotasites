import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { padaria, siteRow, withSite } from "./support/supabase";
import { findSmallTargetsWhileScrolling } from "./support/targets";

// E51 part 4: the team's list of managed domains, alerts first, the costs and the actions.

test("the team sees the domains, their alert and costs, and acts on them", async ({
  page,
  context,
}) => {
  const state = await withSite(context, {
    site: siteRow("live", { subdomain: "padaria-do-ze" }),
    draft: padaria,
    admin: true,
  });
  await page.goto("/admin/dominios");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Domínios");
  await expect(page.getByRole("link", { name: "Domínios" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByRole("alert").filter({ hasText: "pede atenção" })).toHaveText(
    "1 domínio pede atenção.",
  );
  await expect(page.getByText("O e-mail da ICANN não foi confirmado em 3 dias")).toBeVisible();
  await expect(page.getByText("oficina-nova (site excluído)")).toBeVisible();
  await expect(page.getByText("Registrados em 30 dias")).toBeVisible();
  if (process.env.E51_SHOTS) {
    const width = test.info().project.name === "mobile" ? 390 : 1440;
    await page.setViewportSize({ width, height: 1100 });
    await page.screenshot({
      path: `${process.env.E51_SHOTS}/${width}/painel-dominios.png`,
      fullPage: true,
    });
  }
  const axe = await new AxeBuilder({ page }).include("main").analyze();
  expect(axe.violations).toEqual([]);
  expect(await findSmallTargetsWhileScrolling(page)).toEqual([]);

  await page.getByRole("button", { name: "E-mail ICANN confirmado" }).click();
  await expect(page.getByRole("status")).toHaveText("padariadoze.com: feito.");
  expect(state.adminPosts.at(-1)).toEqual({
    path: "/api/admin/domains",
    body: { id: "e5100000-0000-4000-8000-000000000001", action: "verified" },
  });
});

test("clients never reach the domains list", async ({ page, context }) => {
  await withSite(context, {
    site: siteRow("live", { subdomain: "padaria-do-ze" }),
    draft: padaria,
  });
  await page.goto("/admin/dominios");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Acesso restrito");
});
