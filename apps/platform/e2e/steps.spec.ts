import type { FormDraft } from "@brotasites/schema/v1.2";
import { expect, test } from "@playwright/test";
import {
  allBefore,
  allSteps,
  padaria,
  SITE,
  siteRow,
  threeDirections,
  USER,
  withSite,
} from "./support/supabase";

// Steps 2 to 5: brand, sections, content with photos and consent, contact with hours.

const at = (slug: string) => `/criar/${SITE}/${slug}`;

test("brand: up to 2 feelings and 3 colors", async ({ page, context }) => {
  const state = await withSite(context, { draft: padaria, completed: allBefore("marca") });
  await page.goto(at("marca"));
  await page.getByText(/^Acolhedor:/).click();
  await page.getByText(/^Moderno:/).click();
  await expect(page.getByRole("checkbox", { name: /^Ousado:/ })).toBeDisabled();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Adicionar cor" }).click();
  await expect(page.getByRole("button", { name: "Adicionar cor" })).toHaveCount(0);
  await page.getByRole("button", { name: "Próximo: páginas" }).click();
  await expect(page).toHaveURL(new RegExp(at("secoes")));
  await expect
    .poll(() => state.draft)
    .toMatchObject({ brand: { feelings: ["acolhedor", "moderno"] } });
});

test("pages: the family's recommended ones come on, the rest wait", async ({ page, context }) => {
  const state = await withSite(context, { draft: padaria, completed: allBefore("secoes") });
  await page.goto(at("secoes"));
  await expect(
    page.getByRole("heading", { name: "Quais páginas o seu site vai ter?" }),
  ).toBeVisible();
  await expect(page.getByRole("switch", { name: "Cardápio" })).toBeChecked();
  await expect(page.getByRole("switch", { name: "Galeria" })).toBeChecked();
  // E59: three groups, the first named after the trade.
  const recommended = page.getByRole("list", { name: "Recomendadas para Padaria" });
  await expect(recommended.getByRole("switch")).toHaveCount(3);
  const more = page.getByRole("list", { name: "Você também pode ter" });
  // An older draft with services keeps them on.
  await expect(more.getByRole("switch", { name: "Serviços" })).toBeChecked();
  await expect(
    page.getByRole("list", { name: "Na página inicial" }).getByRole("switch"),
  ).toHaveCount(2);
  await expect(page.getByRole("switch", { name: "Marcas" })).toHaveCount(0);
  await expect(page.getByRole("switch", { name: "Depoimentos" })).not.toBeChecked();
  await page.getByRole("switch", { name: "Depoimentos" }).click();
  await page.getByRole("switch", { name: "Equipe" }).click();
  await page.getByRole("button", { name: "Próximo: conteúdo" }).click();
  await expect(page).toHaveURL(new RegExp(at("conteudo")));
  await expect.poll(() => state.draft.sections).toContain("depoimentos");
  await expect.poll(() => state.draft.pages).toEqual(["cardapio", "equipe"]);
});

test("content: each page that is on asks for its items", async ({ page, context }) => {
  const state = await withSite(context, {
    draft: { ...padaria, pages: ["cardapio"] },
    completed: allBefore("conteudo"),
  });
  await page.goto(at("conteudo"));
  await page.getByLabel("Nome").nth(1).fill("Pão de queijo");
  await page.getByLabel("Preço").nth(1).fill("R$ 2,50");
  await expect
    .poll(() => (state.draft as FormDraft).content?.catalog?.cardapio?.[0])
    .toMatchObject({ name: "Pão de queijo", price: "R$ 2,50" });
});

test("pages: a page that no longer fits stays while it has content (E59)", async ({
  page,
  context,
}) => {
  const gym = { ...padaria.business, category: "academia" };
  const menu = { catalog: { cardapio: [{ name: "Suco verde" }] } };
  const state = await withSite(context, {
    draft: { ...padaria, business: gym, pages: ["cardapio", "precos"], content: menu },
    completed: allBefore("secoes"),
  });
  await page.goto(at("secoes"));
  await expect(page.getByRole("switch", { name: "Cardápio" })).toBeChecked();
  await expect(page.getByRole("switch", { name: "Produtos" })).toHaveCount(0);
  // Another switch does not take it away, and turning it off deletes nothing.
  await page.getByRole("switch", { name: "Equipe" }).click();
  await expect.poll(() => state.draft.pages).toEqual(["cardapio", "precos", "equipe"]);
  await page.getByRole("switch", { name: "Cardápio" }).click();
  await expect.poll(() => state.draft.pages).toEqual(["precos", "equipe"]);
  await expect(page.getByRole("switch", { name: "Cardápio" })).not.toBeChecked();
  expect(state.draft.content).toEqual(menu);
});

test("pages: a gym without a menu is not offered one (E59)", async ({ page, context }) => {
  await withSite(context, {
    draft: {
      ...padaria,
      business: { ...padaria.business, category: "academia" },
      pages: ["cardapio"],
    },
    completed: allBefore("secoes"),
  });
  await page.goto(at("secoes"));
  await expect(page.getByRole("switch", { name: "Cursos e turmas" })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Cardápio" })).toHaveCount(0);
});

test("content: with no item and a short description, step 4 says what is missing (E59)", async ({
  page,
  context,
}) => {
  await withSite(context, {
    draft: {
      business: { ...padaria.business, category: "roupas", description: "Loja de roupas." },
      pages: ["produtos"],
      sections: ["sobre", "contato"],
    },
    completed: allBefore("conteudo"),
  });
  await page.goto(at("conteudo"));
  await page.getByRole("button", { name: "Próximo: contato" }).click();
  await expect(page.locator("#step-problem")).toHaveText(/Informe pelo menos um serviço ou item/);
  await page.getByLabel("Nome").first().fill("Vestido");
  await page.getByRole("button", { name: "Próximo: contato" }).click();
  await expect(page).toHaveURL(new RegExp(at("contato")));
});

test("form: one sentence says what is mandatory, and the badge is read with the label (E59)", async ({
  page,
  context,
}) => {
  await withSite(context, { draft: padaria, completed: allSteps });
  for (const slug of ["negocio", "marca", "conteudo", "contato"]) {
    await page.goto(at(slug));
    await expect(
      page.getByText("Só o que não está marcado como opcional é obrigatório."),
    ).toBeVisible();
  }
  await expect(page.getByRole("textbox", { name: "CEP Opcional" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Rua", exact: true })).toBeVisible();
  await expect(page.getByRole("group", { name: "Redes sociais (opcional)" })).toBeVisible();
});

test("sections: psychology sites never show testimonials", async ({ page, context }) => {
  await withSite(context, {
    draft: { ...padaria, business: { ...padaria.business, category: "psicologia" } },
    completed: allBefore("secoes"),
  });
  await page.goto(at("secoes"));
  await expect(page.getByRole("switch", { name: "Depoimentos" })).toBeDisabled();
  await expect(page.getByText(/não mostram depoimentos/)).toBeVisible();
});

test("content: testimonials need authorization, photos need consent", async ({ page, context }) => {
  const state = await withSite(context, {
    draft: { ...padaria, sections: ["servicos", "depoimentos", "galeria", "contato"] },
    completed: allBefore("conteudo"),
  });
  await page.goto(at("conteudo"));
  const next = page.getByRole("button", { name: "Próximo: contato" });

  await page.getByLabel("Nome do cliente").fill("Maria");
  await page.getByLabel("Depoimento", { exact: true }).fill("O melhor pão da cidade.");
  await next.click();
  await expect(page.locator("#step-problem")).toHaveText(
    "Confirme que a pessoa autorizou o uso do depoimento.",
  );
  await page.getByText("Essa pessoa autorizou o uso do depoimento").click();

  const hero = page.getByRole("region", { name: "Foto principal" });
  await hero.getByLabel("Enviar foto").setInputFiles({
    name: "balcao.jpg",
    mimeType: "image/jpeg",
    buffer: (await import("./support/supabase")).photoBytes,
  });
  await expect(hero.getByRole("button", { name: "Remover a foto" })).toBeVisible();
  expect(state.uploads[0]).toMatch(new RegExp(`^${USER.id}/${SITE}/[0-9a-f-]+\\.webp$`));
  await page.getByLabel("O que aparece na foto").fill("Balcão com pães");
  await page.getByText("Pessoas na foto").click();
  await page.getByText("Aparecem pessoas nesta foto").click();
  await next.click();
  await expect(page.locator("#step-problem")).toHaveText(
    "Confirme que as pessoas da foto autorizaram o uso.",
  );
  await page.getByText("As pessoas da foto autorizaram o uso da imagem.").click();
  await next.click();
  await expect(page).toHaveURL(new RegExp(at("contato")));
});

test("contact: one channel at least, a place, and structured hours", async ({ page, context }) => {
  const state = await withSite(context, {
    draft: { business: padaria.business, content: padaria.content },
    completed: allBefore("contato"),
  });
  await page.goto(at("contato"));
  const next = page.getByRole("button", { name: "Enviar e ver as direções" });
  await next.click();
  await expect(page.locator("#step-problem")).toHaveText(
    "Informe pelo menos um contato: WhatsApp, telefone ou e-mail.",
  );

  await page.getByLabel("WhatsApp").fill("35999990000");
  await expect(page.getByLabel("WhatsApp")).toHaveValue("(35) 99999-0000");
  await page.getByText("Não tenho endereço fixo").click();
  await next.click();
  await expect(page.locator("#step-problem")).toHaveText(
    "Informe os bairros ou cidades que você atende.",
  );
  await page.getByLabel("Bairros ou cidades que você atende").fill("Centro, Jardim América");

  // Hours, day by day (E38): Monday with a lunch break, then copied to Monday to Saturday.
  const monday = page.getByRole("listitem", { name: "Segunda" });
  await monday.getByRole("button", { name: /Adicionar outro horário no mesmo dia/ }).click();
  await expect(monday.getByLabel("Abre de novo")).toHaveValue("14:00");
  await monday.getByLabel("Fecha").first().fill("12:00");
  await monday.getByRole("button", { name: "Copiar o horário de segunda para…" }).click();
  await monday.getByRole("button", { name: "Seg a Sáb" }).click();
  await expect(page.getByRole("switch", { name: "Sábado: aberto" })).toBeChecked();
  await expect(page.getByText("Seg a Sáb 08:00–12:00 e 14:00–18:00; Dom fechado.")).toBeVisible();

  await next.click();
  // The 5th step sends the answers and opens the site's page (no step 6 any more).
  await expect(page).toHaveURL(new RegExp(`/meus-sites/${SITE}$`));
  await expect
    .poll(() => state.draft.contact)
    .toMatchObject({
      whatsapp: "5535999990000",
      hasFixedAddress: false,
      serviceArea: ["Centro", "Jardim América"],
      openingHours: {
        mode: "schedule",
        rules: [
          {
            days: ["mon", "tue", "wed", "thu", "fri", "sat"],
            intervals: [
              { open: "08:00", close: "12:00" },
              { open: "14:00", close: "18:00" },
            ],
          },
        ],
      },
    });
});

test("contact: by appointment and 24 hours need no schedule", async ({ page, context }) => {
  const state = await withSite(context, {
    draft: { business: padaria.business, content: padaria.content },
    completed: allBefore("contato"),
  });
  await page.goto(at("contato"));
  await page.getByLabel("E-mail").fill("ze@padariadoze.com.br");
  await page.getByLabel("Rua").fill("Rua das Flores");
  await page.getByText("Sob agendamento").click();
  await expect(page.getByLabel("Abre")).toHaveCount(0);
  await page.getByText("24 horas").click();
  await page.getByRole("button", { name: "Enviar e ver as direções" }).click();
  await expect(page).toHaveURL(new RegExp(`/meus-sites/${SITE}$`));
  await expect
    .poll(() => state.draft.contact)
    .toMatchObject({ openingHours: { mode: "always", rules: [] } });
});

test("brand after approval: the style stays, the colors can change with AA", async ({
  page,
  context,
}) => {
  const state = await withSite(context, {
    site: siteRow("awaiting_approval", { approved_direction: threeDirections[0]?.id ?? null }),
    draft: padaria,
    completed: allSteps,
    directions: threeDirections,
  });
  await page.goto(at("marca"));
  await expect(page.getByRole("checkbox", { name: /^Acolhedor:/ })).toBeDisabled();
  const primary = page.getByLabel("Cor principal (botões)");
  await expect(primary).toHaveValue("#b45309");
  await primary.fill("#f2e8d5");
  await expect(page.getByText(/Essa cor dificulta a leitura/)).toBeVisible();
  await expect.poll(() => state.draft.colorOverrides).toEqual({ primary: "#F2E8D5" });
  await page.getByRole("button", { name: "Voltar às cores aprovadas" }).click();
  await expect(primary).toHaveValue("#b45309");
});
