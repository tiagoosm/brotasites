import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { findContrastIssues } from "./support/contrast";
import { padaria, SITE, siteRow, withSite } from "./support/supabase";
import { findSmallTargets } from "./support/targets";

// The team panel's frame and "Hoje" (E52): the sections in order, the action queue with its
// states, the global search (Ctrl/Cmd+K) and the phone's bottom bar, with axe, contrast and
// 44px targets, on a desktop and on a phone.

const stopped = {
  site: siteRow("needs_attention", { subdomain: "padaria-do-ze" }),
  draft: padaria,
  admin: true,
};

async function a11y(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(axe.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual(
    [],
  );
  expect(await findContrastIssues(page)).toEqual([]);
  expect(await findSmallTargets(page)).toEqual([]);
}

test.describe("desktop", () => {
  test.skip(({ isMobile }) => isMobile, "the side menu is for desktops");

  test("the side menu lists the sections in order and marks the current one", async ({
    page,
    context,
  }) => {
    await withSite(context, stopped);
    await page.goto("/admin");
    const nav = page.getByRole("navigation", { name: "Área da equipe" });
    await expect(nav.getByRole("link")).toHaveText([
      "Hoje",
      "Sites",
      "Serviços",
      "Clientes e receita",
      "Qualidade",
      "Análises",
      "Domínios",
      "Sistema",
    ]);
    await expect(nav.getByRole("link", { name: "Hoje" })).toHaveAttribute("aria-current", "page");
    await nav.getByRole("link", { name: "Serviços" }).click();
    await expect(page).toHaveURL(/\/admin\/servicos$/);
    const tabs = page.getByRole("navigation", { name: "Páginas desta seção" });
    await expect(tabs.getByRole("link", { name: "Uso", exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await tabs.getByRole("link", { name: "Limites" }).click();
    await expect(page).toHaveURL(/\/admin\/limites$/);
    await expect(nav.getByRole("link", { name: "Serviços" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("the panel fills the screen: the menu stays, only the content scrolls", async ({
    page,
    context,
  }) => {
    await withSite(context, stopped);
    // A short window: the menu is taller than it, and scrolls on its own.
    await page.setViewportSize({ width: 1280, height: 420 });
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("banner")).toHaveCount(0);
    await expect(page.getByRole("contentinfo")).toHaveCount(0);
    const menu = page.getByRole("complementary");
    const box = () => menu.evaluate((element) => element.getBoundingClientRect().toJSON());
    expect(await box()).toMatchObject({ top: 0, left: 0, height: 420 });
    // The search is the menu's first thing, on one line, with nothing past its edge.
    await expect(menu.getByText("Equipe", { exact: true })).toHaveCount(0);
    const search = menu.getByRole("button", { name: /Buscar no painel/ });
    expect(
      await search.evaluate((element) => [
        element.clientHeight,
        element.scrollWidth - element.clientWidth,
      ]),
    ).toEqual([42, 0]);
    await page.mouse.move(900, 200);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    // Still in its place: under a pixel is the scroll's own rounding.
    const after = await box();
    expect(Math.abs(after.top)).toBeLessThan(1);
    expect(after.height).toBe(420);
    const out = menu.getByRole("button", { name: "Sair" });
    await out.scrollIntoViewIfNeeded();
    await expect(out).toBeInViewport();
    // The platform's own address, whole: on the team's host "/" would only lead back here.
    await expect(menu.getByRole("link", { name: "Voltar ao site" })).toHaveAttribute(
      "href",
      /^https?:\/\/[^/]+$/,
    );
    await expect(menu.locator("form")).toHaveAttribute("action", "/auth/sair");
  });

  test("Hoje lists what waits, and an incident leads to the site", async ({ page, context }) => {
    await withSite(context, stopped);
    const started = Date.now();
    await page.goto("/admin");
    const row = page.getByRole("listitem").filter({ hasText: "Padaria do Zé" });
    await expect(row).toContainText("Urgente");
    await expect(row).toContainText("Montar o site");
    console.log(`Hoje: content in ${Date.now() - started} ms`);
    await a11y(page);
    await page.screenshot({ path: "test-results/e52-hoje-desktop.png", fullPage: true });
    await row.getByRole("link", { name: "Ver o que deu errado" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/sites/${SITE}$`));
    await expect(
      page.getByRole("navigation", { name: "Área da equipe" }).getByRole("link", { name: "Sites" }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("a failed site runs again from Hoje, after a confirmation", async ({ page, context }) => {
    const state = await withSite(context, {
      ...stopped,
      site: { ...stopped.site, status: "needs_attention" },
    });
    await page.goto("/admin");
    const row = page.getByRole("listitem").filter({ hasText: "Padaria do Zé" });
    await expect(row).toContainText("Urgente");
    await row.getByRole("button", { name: "Tentar de novo" }).click();
    expect(state.adminPosts).toEqual([]);
    await row.getByRole("button", { name: "Confirmar: tentar de novo" }).click();
    await expect
      .poll(() => state.adminPosts.at(-1))
      .toEqual({
        path: `/api/admin/sites/${SITE}/retry`,
        body: { confirm: true },
      });
  });

  test("a domain alert a retry cannot fix offers only 'resolved'", async ({ page, context }) => {
    const state = await withSite(context, {
      ...stopped,
      today: {
        items: [
          {
            kind: "domain",
            id: "domain-o1",
            title: "padariadoze.com.br",
            context: "Preço acima de DOMAINS_MAX_PRICE_USD: não registrado.",
            since: "2026-12-03T10:00:00Z",
            severity: "attention",
            href: "/admin/dominios",
            actions: [{ kind: "domain_resolve", id: "o1" }],
          },
        ],
        unreadable: [],
      },
    });
    await page.goto("/admin");
    const row = page.getByRole("listitem").filter({ hasText: "padariadoze.com.br" });
    await expect(row.getByRole("button", { name: "Tentar de novo" })).toHaveCount(0);
    await row.getByRole("button", { name: "Marcar como resolvido" }).click();
    await row.getByRole("button", { name: "Confirmar: marcar como resolvido" }).click();
    await expect
      .poll(() => state.adminPosts.at(-1))
      .toEqual({ path: "/api/admin/domains", body: { id: "o1", action: "resolve" } });
  });

  test("a service near its limit shows in Hoje and leads to Serviços", async ({
    page,
    context,
  }) => {
    await withSite(context, {
      ...stopped,
      today: {
        items: [
          {
            kind: "service",
            id: "service-supabase-db_bytes",
            title: "Supabase: Banco de dados perto do limite",
            context: "425 MB de 500 MB (85%)",
            since: null,
            severity: "attention",
            href: "/admin/servicos",
          },
        ],
        unreadable: [],
      },
    });
    await page.goto("/admin");
    const row = page.getByRole("listitem").filter({ hasText: "Supabase: Banco de dados" });
    await expect(row).toContainText("Serviço");
    await expect(row).toContainText("425 MB de 500 MB (85%)");
    await a11y(page);
    await page.screenshot({ path: "test-results/e52-hoje-alerta-desktop.png", fullPage: true });
    await row.getByRole("link", { name: "Ver serviços" }).click();
    await expect(page).toHaveURL(/\/admin\/servicos$/);
  });

  test("nothing pending says so; a source that failed is never read as nothing", async ({
    page,
    context,
  }) => {
    await withSite(context, { ...stopped, site: siteRow("live"), today: undefined });
    await page.goto("/admin");
    await expect(page.getByText("Nada pendente. Tudo em dia por aqui.")).toBeVisible();

    await withSite(context, {
      ...stopped,
      today: { items: [], unreadable: ["alertas de domínio"] },
    });
    await page.goto("/admin");
    await expect(page.getByRole("alert").filter({ hasText: "Não deu para ler" })).toContainText(
      "Não deu para ler: alertas de domínio.",
    );
    await expect(page.getByText("Nada pendente. Tudo em dia por aqui.")).toHaveCount(0);
  });

  test("the incidents live in Sites > Incidentes", async ({ page, context }) => {
    await withSite(context, stopped);
    await page.goto("/admin/revisao");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Incidentes");
    await expect(
      page
        .getByRole("navigation", { name: "Páginas desta seção" })
        .getByRole("link", { name: "Incidentes" }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("Ctrl+K searches sites and accounts; Enter opens, Esc closes", async ({ page, context }) => {
    const state = await withSite(context, stopped);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hoje");
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Buscar no painel" });
    await expect(dialog).toBeVisible();
    const field = dialog.getByRole("combobox", { name: "Buscar sites, contas e domínios" });
    await expect(field).toBeFocused();
    await field.fill("p");
    await expect(dialog.getByText("Digite pelo menos 2 letras.")).toBeVisible();
    await field.fill("padaria");
    const option = dialog.getByRole("option", { name: /Padaria do Zé/ });
    await expect(option).toHaveAttribute("aria-selected", "true");
    // The query goes in the body, never in an address.
    expect(state.adminPosts.at(-1)).toEqual({ path: "/api/admin/search", body: { q: "padaria" } });
    await a11y(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    // Ctrl+K opens and closes.
    await page.keyboard.press("Control+k");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Control+k");
    await expect(dialog).toBeHidden();
    await page.keyboard.press("Control+k");
    await field.fill("cliente@");
    await expect(dialog.getByRole("group", { name: "Contas" })).toBeVisible();
    await field.fill("padaria");
    await expect(dialog.getByRole("option", { name: /Padaria do Zé/ })).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/admin/sites/${SITE}$`));
  });
});

test.describe("phone", () => {
  test.skip(({ isMobile }) => !isMobile, "the bottom bar is for phones");

  test("a bottom bar with four sections and Mais, and no sideways scroll", async ({
    page,
    context,
  }) => {
    await withSite(context, stopped);
    await page.goto("/admin");
    await expect(page.getByRole("listitem").filter({ hasText: "Padaria do Zé" })).toBeVisible();
    const bar = page.getByRole("navigation", { name: "Área da equipe" });
    await expect(bar.getByRole("link")).toHaveText(["Hoje", "Sites", "Serviços", "Domínios"]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      375,
    );
    await a11y(page);
    // On a narrower phone each card's button and link take a line each, and stay apart.
    await page.setViewportSize({ width: 320, height: 812 });
    expect(await findSmallTargets(page)).toEqual([]);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.screenshot({ path: "test-results/e52-hoje-phone.png", fullPage: true });

    await bar.getByRole("button", { name: "Mais" }).click();
    const sheet = page.getByRole("dialog", { name: "Mais seções" });
    await expect(sheet.getByRole("link")).toHaveText([
      "Clientes e receita",
      "Qualidade",
      "Análises",
      "Sistema",
      "Voltar ao site",
    ]);
    await expect(sheet.getByRole("button", { name: "Sair" })).toBeVisible();
    expect(await findSmallTargets(page)).toEqual([]);
    await page.screenshot({ path: "test-results/e65-mais-phone.png" });
    await sheet.getByRole("link", { name: "Análises" }).click();
    await expect(page).toHaveURL(/\/admin\/analises$/);
    await expect(bar.getByRole("button", { name: "Mais" })).toHaveAttribute("aria-current", "page");
  });
});
