import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { findContrastIssues } from "./support/contrast";
import { padaria, SITE, siteRow, withSite } from "./support/supabase";
import { findSmallTargets } from "./support/targets";

// E52 PR 6: Sistema > Saúde. Each check says its state in words; a source that failed reads
// "Não deu para ler"; pausing asks for a reason and a confirmation; the spreadsheets download.

const admin = (extra: Record<string, unknown> = {}) => ({
  site: siteRow("live", { subdomain: "padaria-do-ze", id: SITE }),
  draft: padaria,
  admin: true,
  ...extra,
});

async function a11y(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(axe.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual(
    [],
  );
  expect(await findContrastIssues(page)).toEqual([]);
  expect(await findSmallTargets(page)).toEqual([]);
}

test("health says each state in words, and the log shows the team's actions", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await withSite(context, admin());
  const started = Date.now();
  await page.goto("/admin/sistema");
  await expect(page.getByRole("heading", { level: 1, name: "Saúde do sistema" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Como está" })).toBeVisible();
  console.log(`sistema loaded in ${Date.now() - started} ms`);
  const health = page.getByRole("region", { name: "Como está" });
  await expect(health.getByText("Pagamentos de teste: nada é cobrado de verdade.")).toBeVisible();
  await expect(health.getByText("Atenção.")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Registro da equipe" }).getByRole("cell", {
      name: "Decisão sobre site",
    }),
  ).toBeVisible();
  await a11y(page);
  await page.screenshot({
    path: `test-results/e52-sistema-${test.info().project.name}.png`,
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test("pausing needs a reason and a confirmation, and resuming says so", async ({
  page,
  context,
}) => {
  const state = await withSite(context, admin());
  await page.goto("/admin/sistema");
  const pause = page.getByRole("region", { name: "Pausa da geração" });
  await pause.getByRole("button", { name: "Pausar a geração" }).click();
  await pause.getByRole("button", { name: "Confirmar: pausar a geração" }).click();
  await expect(pause.getByText("Escreva o motivo (pelo menos 3 letras).")).toBeVisible();
  expect(state.adminPosts.filter((post) => post.path === "/api/admin/system")).toEqual([]);

  await pause.getByLabel("Motivo da pausa").fill("Gasto de IA alto");
  await pause.getByRole("button", { name: "Confirmar: pausar a geração" }).click();
  await expect(pause.getByText(/Motivo: Gasto de IA alto/)).toBeVisible();
  expect(state.adminPosts.at(-1)).toEqual({
    path: "/api/admin/system",
    body: { action: "pause", reason: "Gasto de IA alto", confirm: true },
  });

  await pause.getByRole("button", { name: "Retomar a geração" }).click();
  await pause.getByRole("button", { name: "Confirmar: retomar a geração" }).click();
  await expect(pause.getByLabel("Motivo da pausa")).toBeVisible();
});

test("a source that failed reads Não deu para ler, and the rest still shows", async ({
  page,
  context,
}) => {
  await withSite(
    context,
    admin({ system: { paused: false, reason: null, unreadable: ["jobs", "audit"] } }),
  );
  await page.goto("/admin/sistema");
  const health = page.getByRole("region", { name: "Como está" });
  await expect(health.getByText("Não deu para ler.")).toBeVisible();
  await expect(health.getByText("Respondendo.")).toBeVisible();
  await expect(
    page.getByText("Não deu para ler o registro agora.", { exact: false }),
  ).toBeVisible();
});

test("the spreadsheets are download links to the CSV route", async ({ page, context }) => {
  // The file itself is tested in app/api/admin/system/export/route.test.ts.
  await withSite(context, admin());
  await page.goto("/admin/sistema");
  for (const [name, kind] of [
    ["Baixar registro (CSV)", "registro"],
    ["Baixar lista de sites (CSV)", "sites"],
  ]) {
    const link = page.getByRole("link", { name });
    await expect(link).toHaveAttribute("href", `/api/admin/system/export?tipo=${kind}`);
    await expect(link).toHaveAttribute("download", "");
  }
});

test("no sideways scroll on a phone", async ({ page, context, isMobile }) => {
  test.skip(!isMobile, "phone only");
  await withSite(context, admin());
  await page.goto("/admin/sistema");
  await expect(page.getByRole("region", { name: "Como está" })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
