import AxeBuilder from "@axe-core/playwright";
import { formToSiteConfig13 } from "@brotasites/schema/v1.3";
import { expect, type Page, test } from "@playwright/test";
import {
  allSteps,
  type FakeState,
  padaria,
  photoBytes,
  SITE,
  siteRow,
  threeDirections,
  withSite,
} from "./support/supabase";
import { findSmallTargetsWhileScrolling } from "./support/targets";

// E59 PR 5: the site's page in every status (one main action, no console errors, axe, 44px
// targets, at 360 and 1280px), and changing the site one area at a time.

const page_ = `/meus-sites/${SITE}`;
const PHOTO = "a0000000-0000-4000-8000-000000000001";
const draft = {
  ...padaria,
  business: { ...padaria.business, story: { bestseller: "Pão de queijo e bolo de fubá" } },
  content: {
    ...padaria.content,
    services: [{ name: "Pão de fermentação natural" }, { name: "Bolos", price: "R$ 60" }],
    photos: [{ assetId: PHOTO, alt: "Balcão da padaria" }],
  },
};
const chosen = {
  subdomain: "padaria-do-ze",
  preview_token: "tok_abcdefghijklmnopqrstuvwxyz012345",
  approved_direction: threeDirections[0]?.id ?? null,
};
const paid = (daysAgo = 10) => [
  {
    amount_cents: 29700,
    paid_at: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
    status: "paid",
    plan: "completo",
  },
];
const publishedAt = new Date(Date.now() - 10 * 86_400_000).toISOString();
const withStatus = (status: string, extra = {}): Partial<FakeState> => ({
  site: siteRow(status, { ...chosen, ...extra }),
  draft: structuredClone(draft),
  completed: allSteps,
  directions: threeDirections,
  config: formToSiteConfig13(draft as never),
  events: [{ id: 1, kind: "note", message: "Site criado.", created_at: "2026-12-01T10:00:00Z" }],
});
const live = () => ({
  ...withStatus("live", { published_at: publishedAt }),
  payments: paid(),
  renewal: { ...base, state: "too_early", opensAt: "2026-11-11T12:00:00.000Z" },
});
const base = { coveredUntil: "2027-01-10T12:00:00.000Z", priceCents: 14900, planName: "Completo" };
const renewal = {
  ...base,
  state: "open",
  coversFrom: "2027-01-10T12:00:00.000Z",
  coversUntil: "2028-01-10T12:00:00.000Z",
  graceEndsAt: "2027-02-09T12:00:00.000Z",
};

const statuses: [string, Partial<FakeState>, { label: string; action: string | null }][] = [
  [
    "rascunho",
    { ...withStatus("draft", { approved_direction: null }), completed: ["negocio"] },
    { label: "Rascunho", action: "Continuar respondendo" },
  ],
  [
    "gerando",
    withStatus("generating_directions", { approved_direction: null }),
    { label: "Criando as 3 direções", action: null },
  ],
  [
    "escolher",
    withStatus("awaiting_direction_choice", { approved_direction: null }),
    { label: "Escolha uma das 3", action: "Escolher o visual" },
  ],
  ["montando", withStatus("building"), { label: "Montando seu site", action: null }],
  [
    "aguardando",
    withStatus("awaiting_approval"),
    { label: "Site pronto para conferir", action: "Aprovar e publicar" },
  ],
  ["no-ar", live(), { label: "No ar", action: null }],
  [
    "carencia",
    { ...live(), site: siteRow("grace", { ...chosen, published_at: publishedAt }), renewal },
    { label: "Renovação pendente", action: "Renovar" },
  ],
  [
    "fora-do-ar",
    {
      ...live(),
      site: siteRow("offline", { ...chosen, published_at: publishedAt, offline_by: "owner" }),
    },
    { label: "Fora do ar", action: "Recolocar no ar" },
  ],
  [
    "suspenso",
    { ...live(), site: siteRow("suspended", { ...chosen, published_at: publishedAt }) },
    { label: "Suspenso", action: null },
  ],
  [
    "atencao",
    withStatus("needs_attention", { status_message: "Algo deu errado do nosso lado." }),
    { label: "Precisa de atenção", action: "Tentar de novo" },
  ],
];

const SHOTS = process.env.E59_SHOTS;
async function checkScreen(page: Page, name: string) {
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
  expect(await findSmallTargetsWhileScrolling(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  if (SHOTS) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
  }
}

for (const width of [360, 1280]) {
  test.describe(`at ${width}px`, () => {
    test.use({ viewport: { width, height: 800 }, reducedMotion: "reduce" });
    test.beforeEach(({ page: _page }, info) => {
      test.skip(info.project.name !== "desktop", "the sizes are set here");
    });

    for (const [name, state, { label, action }] of statuses) {
      test(`${name}: its label and one main action`, async ({ page, context }) => {
        const errors: string[] = [];
        page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
        page.on("pageerror", (e) => errors.push(e.message));
        await withSite(context, structuredClone(state));
        await page.goto(page_);
        const top = page.locator("main header").first();
        await expect(top.getByRole("status").first()).toContainText(label);
        const main = top.locator("[data-slot=button][data-variant=default]");
        if (action) await expect(main).toHaveText([action]);
        else await expect(main).toHaveCount(0);
        await checkScreen(page, `${name}-${width}`);
        expect(errors).toEqual([]);
      });
    }

    for (const area of ["textos", "fotos", "contato", "horarios", "itens", "cores", "paginas"]) {
      test(`the panel ${area} passes axe, targets and width`, async ({ page, context }) => {
        await withSite(context, live());
        await page.goto(`${page_}#editar-${area}`);
        await expect(page.getByRole("button", { name: "Salvar" })).toBeVisible();
        await checkScreen(page, `painel-${area}-${width}`);
      });
    }

    for (const area of ["Domínio", "Plano e renovação", "Histórico"]) {
      test(`the area ${area} passes axe, targets and width`, async ({ page, context }) => {
        await withSite(context, { ...live(), renewal });
        await page.goto(page_);
        await page.getByRole("button", { name: area, exact: true }).click();
        await expect(page.getByRole("button", { name: area, exact: true })).toHaveAttribute(
          "aria-expanded",
          "true",
        );
        await checkScreen(page, `area-${area}-${width}`);
      });
    }
  });
}

const card = (page: Page, name: string) =>
  page.getByRole("button", { name: new RegExp(`^${name}`) });

test("changes add up, and one button updates the site", async ({ page, context }) => {
  const state = await withSite(context, live());
  await page.goto(page_);
  await expect(page.getByRole("button", { name: "Atualizar meu site" })).toHaveCount(0);

  await card(page, "Contato").click();
  await expect(page.getByRole("heading", { name: "Contato", level: 3 })).toBeFocused();
  // Only the area's own fields: opening hours have their own card.
  await expect(page.getByLabel("Abre")).toHaveCount(0);
  await page.getByLabel(/^E-mail/).fill("ze@padariadoze.com.br");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("1 mudança não publicada")).toBeVisible();
  await expect(card(page, "Contato")).toContainText("Mudou, não publicada");
  await expect(card(page, "Contato")).toBeFocused();

  await card(page, "Horários").click();
  await page.getByText("24 horas").click();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("2 mudanças não publicadas")).toBeVisible();
  expect(state.draft).toMatchObject({
    contact: { email: "ze@padariadoze.com.br", openingHours: { mode: "always" } },
    edits: { pending: ["contato", "horarios"] },
  });

  await page.getByRole("button", { name: "Atualizar meu site" }).click();
  await expect(page.getByRole("status").first()).toContainText("Montando seu site");
  expect(state.rpc.at(-1)?.name).toBe("request_rebuild");
  // The published site is still there while the new version is made.
  await expect(page.getByText("padaria-do-ze.sites.localhost").first()).toBeVisible();
});

test("a second change keeps the first one when the page could not be read again", async ({
  page,
  context,
}) => {
  const state = await withSite(context, live());
  await page.goto(page_);
  await card(page, "Contato").click();
  await page.getByLabel(/^E-mail/).fill("ze@padariadoze.com.br");
  await page.route("**/rest/v1/sites?**", (route) =>
    route.request().method() === "GET" ? route.abort() : route.fallback(),
  );
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("1 mudança não publicada")).toBeVisible();
  await card(page, "Horários").click();
  await page.getByText("24 horas").click();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("2 mudanças não publicadas")).toBeVisible();
  expect(state.draft).toMatchObject({
    contact: { email: "ze@padariadoze.com.br", openingHours: { mode: "always" } },
    edits: { pending: ["contato", "horarios"] },
  });
});

test("Publicar waits for the changes not in the site yet", async ({ page, context }) => {
  const state = await withSite(context, withStatus("awaiting_approval"));
  state.draft = { ...state.draft, edits: { pending: ["itens"] } };
  await page.goto(`${page_}/publicar`);
  await expect(page.getByText("1 mudança não publicada")).toBeVisible();
  await expect(page.getByRole("button", { name: "Aprovar e publicar" })).toHaveCount(0);
  await page.getByRole("link", { name: "Atualizar meu site" }).click();
  await expect(page.getByRole("button", { name: "Atualizar meu site" })).toBeVisible();
});

test("canceling keeps nothing, and saving without a change counts nothing", async ({
  page,
  context,
}) => {
  const state = await withSite(context, live());
  await page.goto(`${page_}#editar-contato`);
  await page.getByLabel(/^E-mail/).fill("outro@exemplo.com");
  await page.getByRole("button", { name: "Cancelar" }).click();
  await card(page, "Contato").click();
  await expect(page.getByLabel(/^E-mail/)).toHaveValue("");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(card(page, "Contato")).toBeVisible();
  await expect(page.getByText(/não publicada/)).toHaveCount(0);
  expect(state.saved).toEqual([]);
});

test("a wrong answer says so and stays open; a failed save keeps what was typed", async ({
  page,
  context,
}) => {
  const state = await withSite(context, live());
  await page.goto(`${page_}#editar-contato`);
  await page.getByLabel(/^E-mail/).fill("ze@");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.locator("main form").getByRole("alert").last()).toBeFocused();
  expect(state.saved).toEqual([]);

  await page.getByLabel(/^E-mail/).fill("ze@padariadoze.com.br");
  await page.route("**/rest/v1/site_configs**", (route) =>
    route.request().method() === "PATCH" ? route.fulfill({ status: 500 }) : route.fallback(),
  );
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Não foi possível salvar agora.")).toBeVisible();
  await expect(page.getByLabel(/^E-mail/)).toHaveValue("ze@padariadoze.com.br");
});

test("Textos opens with the words on the site and keeps the client's own", async ({
  page,
  context,
}) => {
  const state = await withSite(context, live());
  await page.goto(`${page_}#editar-textos`);
  const first = page.locator("main form fieldset").first().getByRole("textbox").first();
  await expect(first).not.toHaveValue("");
  await first.fill("Pão quente todo dia");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("1 mudança não publicada")).toBeVisible();
  const edits = state.draft.edits as { texts: Record<string, string>; rewrite?: boolean };
  expect(Object.values(edits.texts)).toEqual(["Pão quente todo dia"]);
  // Only the client's data changed: the AI is not asked for new texts.
  expect(edits.rewrite).toBeUndefined();
});

test("the colors keep AA and the approved look stays", async ({ page, context }) => {
  const state = await withSite(context, live());
  await page.goto(`${page_}#editar-cores`);
  await expect(page.getByRole("checkbox", { name: /^Acolhedor:/ })).toHaveCount(0);
  const primary = page.getByLabel("Cor principal (botões)");
  await expect(primary).toHaveValue("#b45309");
  await primary.fill("#f2e8d5");
  await expect(page.getByText(/Essa cor dificulta a leitura/)).toBeVisible();
  await page.getByRole("button", { name: "Voltar às cores aprovadas" }).click();
  await expect(primary).toHaveValue("#b45309");
  await primary.fill("#7a3a05");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(card(page, "Cores e logo")).toContainText("Mudou, não publicada");
  expect(state.draft.colorOverrides).toEqual({ primary: "#7A3A05" });
});

test("a photo removed and then canceled is not deleted; one sent and canceled is", async ({
  page,
  context,
}) => {
  const state = await withSite(context, live());
  await page.goto(`${page_}#editar-fotos`);
  await page
    .getByRole("button", { name: /^Remover/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(card(page, "Fotos")).toContainText("1 foto");
  expect(state.removed).toEqual([]);

  await card(page, "Fotos").click();
  await page
    .locator("main form input[type=file]")
    .first()
    .setInputFiles({ name: "forno.jpg", mimeType: "image/jpeg", buffer: photoBytes });
  await expect.poll(() => state.uploads.length).toBeGreaterThan(0);
  await expect(page.getByText(/Enviando/)).toHaveCount(0);
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect.poll(() => state.removed.length).toBeGreaterThan(0);
  expect(state.saved).toEqual([]);

  await card(page, "Fotos").click();
  const before = state.removed.length;
  await page
    .getByRole("button", { name: /^Remover/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(card(page, "Fotos")).toContainText("Mudou, não publicada");
  await expect.poll(() => state.removed.length).toBeGreaterThan(before);
});

test("a new version of a paid site: update first, then publish without paying", async ({
  page,
  context,
}) => {
  const state = await withSite(context, {
    ...withStatus("awaiting_approval", { published_at: publishedAt }),
    payments: paid(),
  });
  state.draft = { ...state.draft, edits: { pending: ["itens"] } };
  await page.goto(page_);
  await expect(page.getByRole("button", { name: "Publicar as mudanças" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Atualizar meu site" })).toBeVisible();
  state.draft = { ...state.draft, edits: {} };
  await page.reload();
  await expect(page.getByRole("status").first()).toContainText("Nova versão pronta");
  // Paid for: it cannot be discarded.
  await expect(page.getByText("Descartar este site")).toHaveCount(0);
  await page.getByRole("button", { name: "Publicar as mudanças" }).click();
  await expect.poll(() => state.approvedPlans).toEqual(["completo"]);
});

test("in the days after an update, the plan's change period shows its last day", async ({
  page,
  context,
}) => {
  await withSite(context, live());
  await page.goto(page_);
  await expect(
    page.getByText(/^Mudanças incluídas no plano Completo até \d{2}\/\d{2}\/\d{4}\.$/),
  ).toBeVisible();
});

test("the steps lead to the site's page once a look is chosen", async ({ page, context }) => {
  await withSite(context, live());
  await page.goto(`/criar/${SITE}/conteudo`);
  await expect(page).toHaveURL(new RegExp(`${page_}$`));
});

test("copying the address", async ({ page, context }, info) => {
  test.skip(info.project.name !== "desktop", "clipboard permission");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await withSite(context, live());
  await page.goto(page_);
  await page.getByRole("button", { name: "Copiar o endereço" }).click();
  await expect(page.getByRole("button", { name: "Copiado o endereço" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
    /^https?:\/\/padaria-do-ze\./,
  );
});
