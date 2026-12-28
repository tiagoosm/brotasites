import { aiCeilingWaitMessage } from "@brotasites/schema/job-error";
import {
  type FormDraft,
  formToSiteConfig13,
  type SiteConfig13,
  siteConfig13Schema,
} from "@brotasites/schema/v1.3";
import { expect, test } from "@playwright/test";
import { padaria, SITE, siteRow, threeDirections, withSite } from "./support/supabase";

// E64: what the person sees of a site the AI drew: the sentence of each sample, the page's own
// sentences to change, what is made after the payment, and a look that is not the one they chose.

const dashboard = `/meus-sites/${SITE}`;
const allSteps = ["negocio", "marca", "paginas", "conteudo", "contato"];
const draft = {
  ...padaria,
  content: {
    ...("content" in padaria ? (padaria.content as object) : {}),
    catalog: { cardapio: Array.from({ length: 12 }, (_, at) => ({ name: `Bolo ${at + 1}` })) },
  },
  pages: ["cardapio"],
} as unknown as FormDraft & Record<string, unknown>;

function built(change: Partial<SiteConfig13>): SiteConfig13 {
  return siteConfig13Schema.parse({ ...formToSiteConfig13(draft), ...change });
}
const hex = "#1C1917";
const drawing: SiteConfig13["drawing"] = {
  version: 2,
  sentence: "Balcão de madeira e letras grandes.",
  tokens: {
    colors: {
      background: "#FFFDF9",
      surface: "#F4EEE6",
      text: hex,
      muted: "#57534E",
      primary: "#B45309",
      onPrimary: "#FFFFFF",
      accent: "#B45309",
    },
    extra: {},
    fonts: { title: "manrope", body: "manrope" },
  },
  texts: { opening: "Pão quente o dia todo" },
  fields: [
    {
      key: "opening",
      group: "Primeira tela",
      label: "Título principal",
      max: 90,
      multiline: false,
      optional: false,
    },
  ],
  css: "",
  header: "<header></header>",
  main: '<section id="abertura"><h1 data-text="text.opening"></h1></section>',
  footer: "<footer></footer>",
  pages: {},
};
const ready = {
  draft,
  completed: allSteps,
  directions: threeDirections,
  site: siteRow("awaiting_approval", {
    subdomain: "padaria-do-ze",
    preview_token: "tok_abcdefghijklmnopqrstuvwxyz012345",
    approved_direction: threeDirections[0]?.id ?? null,
  }),
};

test("each sample says what the AI drew", async ({ page, context }) => {
  await withSite(context, {
    ...ready,
    site: siteRow("awaiting_direction_choice"),
    directions: threeDirections.map((item) => ({
      ...item,
      sentence: `Frase de ${item.direction}.`,
    })),
  });
  await page.goto(dashboard);
  await expect(page.getByText("Frase de evolucao.")).toBeVisible();
  await expect(page.getByText("Cada uma mostra o começo do seu site.")).toBeVisible();
});

test("the drawing's own sentences can be changed", async ({ page, context }) => {
  const state = await withSite(context, { ...ready, config: built({ drawing }) });
  await page.goto(`${dashboard}#editar-textos`);
  const title = page.getByLabel("Título principal");
  await expect(title).toHaveValue("Pão quente o dia todo");
  await title.fill("Pão do meu jeito");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByRole("button", { name: "Salvar" })).toBeHidden();
  expect(state.draft).toMatchObject({
    edits: { texts: { "drawing.texts.opening": "Pão do meu jeito" } },
  });
});

test("before paying, the person reads which pages are made after it", async ({ page, context }) => {
  await withSite(context, { ...ready, config: built({ drawing }) });
  await page.goto(`${dashboard}/publicar`);
  await expect(page.getByText("A página Cardápio é criada no mesmo estilo")).toBeVisible();
  await expect(page.getByRole("button", { name: "Aprovar e publicar" })).toBeEnabled();
});

test("a look that is not the one they chose needs a yes before paying", async ({
  page,
  context,
}) => {
  const state = await withSite(context, { ...ready, config: built({ drawingDropped: true }) });
  await page.goto(`${dashboard}/publicar`);
  const approve = page.getByRole("button", { name: "Aprovar e publicar" });
  await expect(page.getByText("O visual que você escolheu não ficou bom")).toBeVisible();
  await expect(approve).toBeDisabled();
  await page.getByRole("checkbox", { name: "Vi o site novo e quero publicar assim" }).check();
  await approve.click();
  await expect(page).toHaveURL(new RegExp(`${dashboard}/pagamento`));
  expect(state.acceptedNewLook).toBe(true);
});

test("a site waiting for the account's AI ceiling says when it goes on, and offers no retry", async ({
  page,
  context,
}) => {
  const message = aiCeilingWaitMessage(new Date("2027-01-10T15:00:00Z"));
  await withSite(context, {
    ...ready,
    site: siteRow("generating_directions", { status_message: message }),
  });
  await page.goto(dashboard);
  await expect(page.getByText(message).first()).toBeVisible();
  await expect(page.getByText("Na fila", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Tentar de novo" })).toHaveCount(0);
});
