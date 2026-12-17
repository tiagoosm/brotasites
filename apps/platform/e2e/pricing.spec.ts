import { expect, test } from "@playwright/test";

// The price section and every answer that mentions price read from src/config/pricing.ts.

test("the home page shows the three plans, Completo highlighted (E50)", async ({ page }) => {
  await page.goto("/");
  const section = page.getByRole("region", { name: "Quanto custa" });
  await expect(section).toContainText("Criar e ver o site pronto é grátis.");
  const plans = section.getByRole("list", { name: "Planos" }).locator(":scope > li");
  // The reading order is the price order.
  await expect(plans).toHaveCount(3);
  await expect(plans.nth(0)).toHaveAttribute("data-plan", "essencial");
  await expect(plans.nth(1)).toHaveAttribute("data-plan", "completo");
  await expect(plans.nth(2)).toHaveAttribute("data-plan", "premium");
  for (const [id, price] of [
    ["essencial", /R\$\s197/],
    ["completo", /R\$\s297/],
    ["premium", /R\$\s497/],
  ] as const) {
    const card = section.locator(`[data-plan="${id}"]`);
    await expect(card).toContainText(price);
    await expect(card).toContainText("pagamento único");
    await expect(card).toContainText("12 meses de hospedagem");
    // The same lines, in the same order, in every card.
    await expect(card.locator("[data-feature]")).toHaveCount(6);
  }
  // The badge is read as part of the plan's name.
  await expect(section.getByRole("heading", { name: "Completo, mais popular" })).toBeVisible();
  await expect(section.locator('[data-plan="completo"]')).toContainText("Mais popular");
  await expect(section.locator('[data-plan="essencial"]')).toContainText("Sem cópia para baixar");
  await expect(section.locator('[data-plan="completo"]')).toContainText(
    "Use o seu próprio domínio (conexão incluída)",
  );
  await expect(section.locator('[data-plan="essencial"]')).toContainText(/Endereço seunegocio\./);
  await expect(section.locator('[data-plan="premium"]')).toContainText(
    "Ajustes pelo painel por 12 meses",
  );
  // The per-month limit is not enforced yet: never promised.
  await expect(section).not.toContainText("por mês");
  await expect(section.getByRole("link", { name: "Começar com o Premium" })).toHaveAttribute(
    "href",
    "/criar?plano=premium",
  );
  await expect(section).toContainText(/Essencial R\$\s79 · Completo R\$\s149 · Premium R\$\s249/);
  // The guarantee stays marked until it is reviewed by a lawyer.
  await expect(section).toContainText("Texto pendente de revisão jurídica");
  await expect(section).not.toContainText("freelancer");
  // E58: a test price never shows on the home page; the normal prices stay.
  await expect(section).not.toContainText("Preço de teste");
  await expect(section).not.toContainText(/R\$\s1(?!\d)/);
});

test("only the Completo card glows; phones show it first (E50)", async ({ page }) => {
  await page.goto("/");
  const section = page.getByRole("region", { name: "Quanto custa" });
  await expect(page.locator(".glow-card")).toHaveCount(1);
  await expect(section.locator('[data-plan="completo"] .glow-card')).toHaveCount(1);
  const top = async (id: string) =>
    (await section.locator(`[data-plan="${id}"]`).boundingBox())?.y ?? 0;
  const wide = (page.viewportSize()?.width ?? 0) >= 1024;
  if (wide) {
    expect(Math.abs((await top("essencial")) - (await top("completo")))).toBeLessThan(2);
  } else {
    expect(await top("completo")).toBeLessThan(await top("essencial"));
    expect(await top("essencial")).toBeLessThan(await top("premium"));
  }
  // No sideways scrolling.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("help answers about price, changes and leaving agree with the price section", async ({
  page,
}) => {
  await page.goto("/ajuda#quanto-custa");
  await expect(page.getByRole("region", { name: "Quanto custa?" })).toContainText(/R\$\s297/);
  for (const question of [
    "Posso mudar o site depois de publicar?",
    "E se eu não quiser mais?",
    "Qual vai ser o endereço do meu site?",
  ]) {
    await page.getByRole("button", { name: question }).click();
  }
  await expect(
    page.getByRole("region", { name: "Posso mudar o site depois de publicar?" }),
  ).toContainText("30 dias");
  await expect(page.getByRole("region", { name: "E se eu não quiser mais?" })).toContainText(
    "pendente de revisão jurídica",
  );
  await expect(
    page.getByRole("region", { name: "Qual vai ser o endereço do meu site?" }),
  ).toContainText(
    "Nos planos Completo e Premium, você pode usar o seu próprio domínio (seunegocio.com.br): a conexão está incluída",
  );
  await page.goto("/termos#preco");
  const terms = page.getByRole("region", { name: "Preço, renovação e reembolso" });
  await expect(terms).toContainText("pendente de revisão jurídica");
  await expect(terms).toContainText("conectar um domínio próprio está incluído e é opcional");
  await expect(terms).not.toContainText(/R\$\s97/);
});
