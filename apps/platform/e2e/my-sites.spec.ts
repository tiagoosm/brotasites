import { expect, test } from "@playwright/test";
import { testPriceActive } from "../src/config/pricing";
import { shownPrice } from "./support/prices";
import {
  allBefore,
  allSteps,
  PAYMENT,
  padaria,
  paymentIdOf,
  SITE,
  siteRow,
  threeDirections,
  withSite,
} from "./support/supabase";

// After the form: sending the answers, the 3 directions on the site page, the finished site,
// the address, approval and the test payment. Generation is asynchronous: no loading screen.

const dashboard = `/meus-sites/${SITE}`;

test("the site pages need an account, and the old page leads to the dashboard", async ({
  page,
}) => {
  await page.goto("/meu-site");
  await expect(page).toHaveURL(/\/entrar\?voltar=%2Fmeus-sites$/);
});

test("sending the answers starts the directions and opens the dashboard", async ({
  page,
  context,
}) => {
  const state = await withSite(context, { draft: padaria, completed: allBefore("contato") });
  // The 5th step ends with a short look at the answers and the send button (E25).
  await page.goto(`/criar/${SITE}/contato`);
  const review = page.locator("#conferir");
  await expect(review.getByRole("group", { name: "Confira antes de enviar" })).toBeVisible();
  await expect(review.getByText(/Padaria do Zé/)).toBeVisible();
  await expect(review.getByRole("link", { name: "Mudar" }).first()).toHaveAttribute(
    "href",
    `/criar/${SITE}/negocio`,
  );
  await expect(review.getByText(/Do seu jeito/)).toBeVisible();
  await page.getByRole("button", { name: "Enviar e ver as direções" }).click();
  await expect(page).toHaveURL(new RegExp(`${dashboard}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Padaria do Zé");
  await expect(page.getByRole("status").first()).toContainText("Criando as 3 direções");
  await expect(page.getByText("Respostas recebidas. Estamos criando as 3 direções.")).toBeVisible();
  expect(state.rpc.map((call) => call.name)).toContain("request_directions");
  // The server asks the database (with the limits) and starts the job itself.
  expect(state.api).toContain(`/api/sites/${SITE}/directions`);
  expect(state.saved.at(-1)?.completed).toEqual(allSteps);
});

test("what is missing to generate is listed, with links back", async ({ page, context }) => {
  await withSite(context, {
    draft: { business: { name: "Padaria do Zé" } },
    completed: allBefore("contato"),
  });
  await page.goto(`/criar/${SITE}/contato`);
  await expect(page.getByText("o tipo de negócio")).toBeVisible();
  await expect(page.getByText("um contato (WhatsApp, telefone ou e-mail)")).toBeVisible();
  await expect(page.locator("#conferir").getByRole("link", { name: "negócio" })).toHaveAttribute(
    "href",
    `/criar/${SITE}/negocio`,
  );
});

test("choosing one of the 3 directions, after a confirmation", async ({ page, context }) => {
  const state = await withSite(context, {
    site: siteRow("awaiting_direction_choice"),
    draft: padaria,
    completed: allSteps,
    directions: threeDirections,
  });
  await page.goto(dashboard);
  const cards = page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3 }) });
  await expect(cards.getByRole("heading", { level: 3 })).toHaveText([
    "Do seu jeito",
    "Um passo além",
    "Outro caminho",
  ]);
  await expect(
    page.getByRole("img", { name: "Direção Um passo além, no computador" }),
  ).toBeVisible();

  const evolution = cards.filter({ hasText: "Um passo além" });
  await evolution.getByRole("button", { name: "Escolher esta" }).click();
  await expect(evolution.getByText("A identidade fica fixa depois disso.")).toBeVisible();
  await evolution.getByRole("button", { name: "Sim, escolher" }).click();
  await expect(page.getByRole("status").first()).toContainText("Montando seu site");
  expect(state.rpc.at(-1)).toEqual({
    name: "choose_direction",
    body: { p_site_id: SITE, p_direction_id: threeDirections[1]?.id },
  });
});

// E57 PR 1: the colors the client chose, on each card that holds them, with a note when one is
// only a detail.
test("the choice screen shows the client's own colors", async ({ page, context }) => {
  await withSite(context, {
    site: siteRow("awaiting_direction_choice"),
    draft: { ...padaria, brand: { brandColors: ["#B45309", "#FFF4D6"], feelings: [] } },
    completed: allSteps,
    // E57: all 3 directions hold the chosen colors exactly.
    directions: threeDirections.map((direction) => ({
      ...direction,
      identity: {
        ...direction.identity,
        palette: { ...direction.identity.palette, primary: "#B45309", accent: "#FFF4D6" },
      },
    })),
  });
  await page.goto(dashboard);
  const cards = page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3 }) });
  await expect(cards).toHaveCount(3);
  for (const card of await cards.all()) {
    const colors = card.getByRole("list", { name: "Suas cores" });
    await expect(colors.getByRole("listitem")).toHaveCount(2);
    await expect(colors.getByText("#B45309")).toBeVisible();
    await expect(
      colors.getByText("Aparece só em detalhes, para o texto continuar fácil de ler."),
    ).toBeVisible();
  }
});

// E59 PR 2: each direction treats the colors its own way, and its card says how.
test("each card says what its direction did with the client's colors", async ({
  page,
  context,
}) => {
  const palettes = [
    { background: "#FFFAF2", primary: "#DC2626", accent: "#F2C230" },
    { background: "#FFE9E4", primary: "#A8170F", accent: "#C99A1C" },
    { background: "#1B1210", primary: "#F2C230", accent: "#DC8A26" },
  ];
  await withSite(context, {
    site: siteRow("awaiting_direction_choice"),
    draft: { ...padaria, brand: { brandColors: ["#DC2626", "#F2C230"], feelings: [] } },
    completed: allSteps,
    directions: threeDirections.map((direction, index) => ({
      ...direction,
      identity: {
        ...direction.identity,
        palette: { ...direction.identity.palette, ...palettes[index] },
      },
      brandRule: [null, "evolved", "contrast"][index],
    })),
  });
  await page.goto(dashboard);
  const card = (name: string) => page.getByRole("listitem").filter({ hasText: name });
  await expect(card("Do seu jeito").getByRole("list", { name: "Suas cores" })).toBeVisible();
  await expect(card("Um passo além")).toContainText("Parte das suas cores, em outros tons.");
  await expect(card("Outro caminho")).toContainText("#F2C230 nos destaques, sobre um fundo novo.");
  await expect(page.getByRole("list", { name: "Suas cores" })).toHaveCount(1);
});

test("a direction drawn before E57, with the hue moved, does not claim the client's colors", async ({
  page,
  context,
}) => {
  await withSite(context, {
    site: siteRow("awaiting_direction_choice"),
    draft: { ...padaria, brand: { brandColors: ["#B45309"], feelings: [] } },
    completed: allSteps,
    directions: threeDirections,
  });
  await page.goto(dashboard);
  // Only the first fixture direction kept #B45309 as its primary.
  await expect(page.getByRole("list", { name: "Suas cores" })).toHaveCount(1);
  await expect(page.getByText("em outros tons")).toHaveCount(0);
});

test("none of the 3 fits: asking for 3 more", async ({ page, context }) => {
  const state = await withSite(context, {
    site: siteRow("awaiting_direction_choice"),
    draft: padaria,
    directions: threeDirections,
  });
  await page.goto(dashboard);
  // E41: the round is spent only after the client says what to change, or skips it.
  const redo = page.getByRole("button", { name: "Nenhuma serviu: criar outras 3" });
  await expect(redo).toHaveAttribute("aria-expanded", "false");
  await redo.click();
  await expect(redo).toHaveAttribute("aria-expanded", "true");
  expect(state.rpc.filter((call) => call.name === "request_directions")).toEqual([]);
  await page.getByRole("button", { name: "Criar sem dizer o motivo" }).click();
  await expect(page.getByRole("status").first()).toContainText("Criando as 3 direções");
  expect(state.rpc.at(-1)).toEqual({ name: "request_directions", body: { p_site_id: SITE } });
});

test("asking for 3 more, saying what to change (E41)", async ({ page, context }) => {
  const state = await withSite(context, {
    site: siteRow("awaiting_direction_choice"),
    draft: padaria,
    directions: threeDirections,
  });
  await page.goto(dashboard);
  await page.getByRole("button", { name: "Nenhuma serviu: criar outras 3" }).click();
  const panel = page.getByRole("region", { name: "O que você não gostou?" });
  const lighter = panel.getByRole("button", { name: "Mais claro" });
  const darker = panel.getByRole("button", { name: "Mais escuro" });
  await lighter.click();
  await expect(lighter).toHaveAttribute("aria-pressed", "true");
  // Opposites replace each other.
  await darker.click();
  await expect(darker).toHaveAttribute("aria-pressed", "true");
  await expect(lighter).toHaveAttribute("aria-pressed", "false");
  await panel.getByRole("button", { name: "Outras fontes" }).click();
  await panel.getByLabel("Quer contar mais? (opcional)").fill("  Queria algo mais  alegre.  ");
  await expect(panel.getByText("29/140")).toBeVisible();
  await panel.getByRole("button", { name: "Criar outras 3" }).click();
  await expect(page.getByRole("status").first()).toContainText("Criando as 3 direções");
  expect(state.rpc.at(-1)).toEqual({
    name: "request_directions",
    body: {
      p_site_id: SITE,
      feedback: { reasons: ["darker", "fonts"], note: "Queria algo mais  alegre." },
    },
  });
});

const finished = {
  draft: padaria,
  completed: allSteps,
  site: siteRow("awaiting_approval", {
    subdomain: "padaria-do-ze",
    preview_token: "tok_abcdefghijklmnopqrstuvwxyz012345",
    approved_direction: threeDirections[0]?.id ?? null,
  }),
};

test("the finished site: private address, approval and the test payment", async ({
  page,
  context,
}) => {
  const state = await withSite(context, finished);
  await page.goto(dashboard);
  await expect(page.getByRole("link", { name: /Ver o site pronto/ })).toHaveAttribute(
    "href",
    `https://previa.sites.localhost/${SITE}/tok_abcdefghijklmnopqrstuvwxyz012345/`,
  );
  await page.getByRole("button", { name: "Aprovar e publicar" }).click();
  await expect(page).toHaveURL(new RegExp(`${dashboard}/pagamento\\?p=${PAYMENT}$`));
  // E50: the default plan, Completo, preselected; the amount is the one the server recorded.
  await expect(page.getByRole("radio", { name: /Completo/ })).toBeChecked();
  await expect(page.getByText("Plano Completo")).toBeVisible();
  await expect(
    page.locator("[data-summary]").getByText(shownPrice("completo"), { exact: true }),
  ).toBeVisible();
  // E58: while a test price is set, the summary says so; the options show today's price.
  await expect(page.locator("[data-summary]").getByText("Preço de teste")).toHaveCount(
    testPriceActive() ? 1 : 0,
  );
  await expect(page.locator("label").filter({ hasText: "Premium" })).toContainText(
    shownPrice("premium"),
  );
  await expect(page.getByText("Pagamento único. Sem mensalidade.")).toBeVisible();
  // Switching plan: a new pending payment, with that plan's amount.
  await page.getByRole("radio", { name: /Premium/ }).click();
  await expect(page).toHaveURL(new RegExp(`${dashboard}/pagamento\\?p=${paymentIdOf("premium")}$`));
  await expect(page.getByText("Plano Premium")).toBeVisible();
  await expect(
    page.locator("[data-summary]").getByText(shownPrice("premium"), { exact: true }),
  ).toBeVisible();
  expect(state.approvedPlans).toEqual(["completo", "premium"]);
  await page.getByRole("button", { name: "Simular pagamento aprovado" }).click();
  await expect(page).toHaveURL(new RegExp(`${dashboard}$`));
  await expect(page.getByRole("status").first()).toContainText("Colocando no ar");
  expect(state.api).toEqual(
    expect.arrayContaining([
      `/api/sites/${SITE}/approve`,
      `/api/payments/${paymentIdOf("premium")}/confirm-stub`,
    ]),
  );
});

test("the plan chosen on the home page is the one preselected at the payment (E50)", async ({
  page,
  context,
}) => {
  const state = await withSite(context, finished);
  // An unknown plan in the address is ignored; a known one is kept.
  const kept = () => page.evaluate(() => window.localStorage.getItem("brotasites:plano"));
  await page.goto("/criar?plano=gratis");
  await page.waitForLoadState("networkidle");
  expect(await kept()).toBeNull();
  // Signed in, /criar leads to Meus sites, with the plan.
  await page.goto("/criar?plano=essencial");
  await expect(page).toHaveURL(/\/meus-sites\?plano=essencial$/);
  await expect.poll(kept).toBe("essencial");
  await page.goto(dashboard);
  await page.getByRole("button", { name: "Aprovar e publicar" }).click();
  await expect(page).toHaveURL(
    new RegExp(`${dashboard}/pagamento\\?p=${paymentIdOf("essencial")}$`),
  );
  await expect(page.getByRole("radio", { name: /Essencial/ })).toBeChecked();
  await expect(
    page.locator("[data-summary]").getByText(shownPrice("essencial"), { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Sem cópia para baixar")).toBeVisible();
  expect(state.approvedPlans).toEqual(["essencial"]);
});

test("asking for changes rebuilds with the approved identity", async ({ page, context }) => {
  const state = await withSite(context, finished);
  await page.goto(dashboard);
  await expect(
    page.getByRole("link", { name: "Textos, itens das páginas e fotos" }),
  ).toHaveAttribute("href", `/criar/${SITE}/conteudo`);
  await page.getByRole("button", { name: "Montar o site de novo com as mudanças" }).click();
  await expect(page.getByRole("status").first()).toContainText("Montando seu site");
  expect(state.rpc.at(-1)?.name).toBe("request_rebuild");
});

test("a build that failed on our side: a generic message and one way to try again (E39)", async ({
  page,
  context,
}) => {
  const state = await withSite(context, {
    ...finished,
    site: {
      ...finished.site,
      status: "needs_attention",
      preview_token: null,
      status_message: "Algo deu errado do nosso lado. Nossa equipe já foi avisada.",
    },
    events: [
      {
        id: 9,
        kind: "job_failed",
        message: "Algo deu errado do nosso lado. Nossa equipe já foi avisada.",
        created_at: "2026-11-12T10:00:00Z",
      },
    ],
  });
  await page.goto(dashboard);
  await expect(page.getByRole("status").first()).toContainText("Precisa de atenção");
  await expect(
    page.getByRole("heading", { name: "Não conseguimos terminar o seu site" }),
  ).toBeVisible();
  // Never the technical detail: that is for the team only.
  await expect(page.getByText(/__name|ReferenceError|stack|JobError/)).toHaveCount(0);
  // One button for it (the rebuild button of "Pedir ajustes" stays out of the way).
  await expect(
    page.getByRole("button", { name: "Montar o site de novo com as mudanças" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.getByRole("status").first()).toContainText("Montando seu site");
  expect(state.rpc.at(-1)?.name).toBe("request_rebuild");
});

test("directions that failed on our side: the page opens and leads back to the answers", async ({
  page,
  context,
}) => {
  await withSite(context, {
    site: siteRow("needs_attention", {
      status_message: "Algo deu errado do nosso lado. Nossa equipe já foi avisada.",
    }),
    draft: padaria,
    completed: allSteps,
  });
  await page.goto(dashboard);
  await expect(page.getByRole("status").first()).toContainText("Precisa de atenção");
  await expect(
    page.getByRole("link", { name: "Revisar as respostas e tentar de novo" }),
  ).toHaveAttribute("href", `/criar/${SITE}/contato`);
});

test("a finished site made from few answers invites the client to tell more (E41)", async ({
  page,
  context,
}) => {
  await withSite(context, {
    ...finished,
    draft: { ...padaria, business: { ...padaria.business, description: "Padaria.", story: {} } },
  });
  await page.goto(dashboard);
  await expect(page.getByText(/Seu site ficaria ainda melhor com mais detalhes/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Pedir ajustes" })).toHaveAttribute(
    "href",
    "#ajustes",
  );
});

test("a finished site says what would earn it a page (E56)", async ({ page, context }) => {
  await withSite(context, {
    ...finished,
    draft: {
      ...padaria,
      pages: ["cardapio"],
      content: { ...padaria.content, catalog: { cardapio: [{ name: "Pão de queijo" }] } },
    },
  });
  await page.goto(dashboard);
  await expect(page.getByText("Para ganhar páginas")).toBeVisible();
  await expect(
    page.getByText("Adicione mais 6 itens para ganhar a página Cardápio."),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Páginas", exact: true })).toHaveAttribute(
    "href",
    `/criar/${SITE}/secoes`,
  );
});

test("a finished site with no photo suggests real ones, once (E41)", async ({ page, context }) => {
  await withSite(context, {
    ...finished,
    draft: {
      ...padaria,
      business: { ...padaria.business, story: { bestseller: "Pão de queijo e bolo de fubá" } },
    },
  });
  await page.goto(dashboard);
  await expect(page.getByText(/com fotos reais do seu espaço/)).toBeVisible();
  await expect(page.getByText(/Envie fotos em/)).toBeVisible();
  await expect(page.getByText(/mais detalhes sobre o seu negócio/)).toHaveCount(0);
});

test("few answers and no photo: one note, one link (E41)", async ({ page, context }) => {
  await withSite(context, {
    ...finished,
    draft: { ...padaria, business: { ...padaria.business, description: "Padaria." } },
  });
  await page.goto(dashboard);
  await expect(page.getByText(/Conte mais e envie fotos em/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Pedir ajustes" })).toHaveCount(1);
});

test("a finished site from full answers shows no such note", async ({ page, context }) => {
  await withSite(context, {
    ...finished,
    draft: {
      ...padaria,
      business: { ...padaria.business, story: { bestseller: "Pão de queijo e bolo de fubá" } },
      content: {
        ...padaria.content,
        photos: [{ assetId: "a0000000-0000-4000-8000-000000000001", alt: "Balcão da padaria" }],
      },
    },
  });
  await page.goto(dashboard);
  await expect(page.getByRole("heading", { name: "Site pronto" })).toBeVisible();
  await expect(page.getByText(/Seu site ficaria/)).toHaveCount(0);
});

test("the address: suggestion, availability and keeping it before approving", async ({
  page,
  context,
}) => {
  const state = await withSite(context, {
    ...finished,
    site: { ...finished.site, subdomain: null },
    taken: ["padaria-do-ze"],
  });
  // "Publicar" is the site's own page now (it was step 7 of the form).
  await page.goto(`${dashboard}/publicar`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Onde o seu site vai morar?");
  await expect(page.getByLabel("Endereço", { exact: true })).toHaveValue("padaria-do-ze");
  await expect(page.getByText("Esse endereço já está em uso.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Aprovar e publicar" })).toBeDisabled();
  await page.getByRole("button", { name: /^Usar padaria-do-ze-/ }).click();
  await expect(page.getByText("Disponível.")).toBeVisible();
  await page.getByRole("button", { name: "Guardar este endereço" }).click();
  await expect(page.getByText("Endereço guardado para o seu site.")).toBeVisible();
  expect(state.site?.subdomain).toMatch(/^padaria-do-ze-santa-rita/);
  await page.getByRole("button", { name: "Aprovar e publicar" }).click();
  await expect(page).toHaveURL(new RegExp(`${dashboard}/pagamento`));
});

const paid = (daysAgo: number, plan = "completo") => [
  {
    amount_cents: 29700,
    paid_at: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
    status: "paid",
    plan,
  },
];

test("a published site can be downloaded as a .zip, once it is the client's (E50)", async ({
  page,
  context,
}) => {
  await withSite(context, {
    ...finished,
    site: { ...finished.site, status: "live" },
    payments: paid(10),
  });
  await page.goto(dashboard);
  await expect(page.getByText("O site é seu.")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar o site (.zip)" }).click();
  expect((await download).suggestedFilename()).toBe("site.zip");
});

test("during the 7 guarantee days the copy is off, with the day it opens (E50)", async ({
  page,
  context,
}) => {
  await withSite(context, {
    ...finished,
    site: { ...finished.site, status: "live" },
    payments: paid(2),
  });
  await page.goto(dashboard);
  await expect(page.getByText(/^O site passa a ser seu em \d{2}\/\d{2}\/\d{4}\.$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Baixar o site (.zip)" })).toBeDisabled();
  await expect(
    page.getByText(/A cópia fica disponível a partir de \d{2}\/\d{2}\/\d{4}/),
  ).toBeVisible();
});

test("the Essencial plan has no copy, and says so without asking for anything (E50)", async ({
  page,
  context,
}) => {
  await withSite(context, {
    ...finished,
    site: { ...finished.site, status: "live" },
    payments: paid(10, "essencial"),
  });
  await page.goto(dashboard);
  await expect(
    page.getByText("O plano Essencial não inclui a cópia do site para baixar."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Baixar o site (.zip)" })).toHaveCount(0);
});

test("old addresses of steps 6 and 7 lead to the site's pages", async ({ page, context }) => {
  await withSite(context, finished);
  await page.goto(`/criar/${SITE}/direcao`);
  await expect(page).toHaveURL(new RegExp(`${dashboard}$`));
  await page.goto(`/criar/${SITE}/endereco`);
  await expect(page).toHaveURL(new RegExp(`${dashboard}/publicar$`));
  await expect(page.getByRole("button", { name: "Aprovar e publicar" })).toBeVisible();
  await page.goto(`/criar/${SITE}/etapa/marca`);
  await expect(page).toHaveURL(new RegExp(`/criar/${SITE}/marca$`));
});

test("before a direction is chosen, Publicar says what comes first", async ({ page, context }) => {
  await withSite(context, { site: siteRow("awaiting_direction_choice"), draft: padaria });
  await page.goto(`${dashboard}/publicar`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ainda não é hora de publicar");
  await expect(page.getByRole("link", { name: "Ir para a página do site" })).toHaveAttribute(
    "href",
    dashboard,
  );
});

test("the site page leads to Publicar when the site is ready", async ({ page, context }) => {
  await withSite(context, { ...finished, site: { ...finished.site, subdomain: null } });
  await page.goto(dashboard);
  await page.getByRole("link", { name: "Publicar: endereço e aprovação" }).click();
  await expect(page).toHaveURL(new RegExp(`${dashboard}/publicar$`));
});
