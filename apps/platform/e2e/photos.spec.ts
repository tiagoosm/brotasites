import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { allSteps, padaria, photoBytes, SITE, withSite } from "./support/supabase";
import { findSmallTargetsWhileScrolling } from "./support/targets";

// E59 PR 4: the general photos by the place they show in, and one photo per item.

const at = `/criar/${SITE}/conteudo`;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const photo = (n: number, extra: object = {}) => ({ assetId: id(n), alt: `Foto ${n}`, ...extra });
const file = (name: string) => ({ name, mimeType: "image/jpeg", buffer: photoBytes });
const place = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const alts = (page: Page, name: string) =>
  place(page, name)
    .getByRole("img")
    .evaluateAll((list) => list.map((img) => (img as HTMLImageElement).alt));

const draftWith = (photos: object[], extra: object = {}) => ({
  ...padaria,
  // A trade that offers the before-and-after and portfolio pages.
  business: { ...padaria.business, category: "sapateiro" },
  sections: ["sobre", "servicos", "galeria", "cta-final", "contato"],
  pages: ["antes-depois"],
  content: { services: [{ name: "Troca de sola" }], photos },
  ...extra,
});

async function open(page: Page, context: Parameters<typeof withSite>[0], draft: object) {
  const state = await withSite(context, {
    draft: draft as Record<string, unknown>,
    completed: [...allSteps],
  });
  await page.goto(at);
  await expect(page.getByRole("heading", { name: "Foto principal" })).toBeVisible();
  return state;
}
type Stored = { photos: { assetId: string; use?: string; pair?: number }[]; photosPlaced?: true };
const stored = (state: { draft: Record<string, unknown> }) => state.draft.content as Stored;

test("an older draft shows each photo where its site shows it, and moves without losing any", async ({
  page,
  context,
}) => {
  const state = await open(
    page,
    context,
    draftWith([photo(1), photo(2, { use: "sobre" }), photo(3), photo(4, { use: "antes" })]),
  );
  await expect.poll(() => alts(page, "Foto principal")).toEqual(["Foto 1"]);
  expect(await alts(page, "Sobre")).toEqual(["Foto 2"]);
  expect(await alts(page, "Galeria")).toEqual(["Foto 3"]);
  expect(await alts(page, "Antes e depois")).toEqual(["Foto 4"]);
  // Looking changes nothing.
  expect(stored(state).photosPlaced).toBeUndefined();

  // Without a drag: the photo's options say where it goes, and the one there takes its place.
  await place(page, "Galeria").getByRole("button", { name: "Opções da foto: Foto 3" }).click();
  await page.getByLabel("Lugar no site").focus();
  // The arrow keys only choose; the photo moves on the button, and the focus goes with it.
  await page.keyboard.press("ArrowUp");
  expect(await alts(page, "Sobre")).toEqual(["Foto 2"]);
  await page.getByLabel("Lugar no site").selectOption({ label: "Foto principal" });
  expect(await alts(page, "Foto principal")).toEqual(["Foto 1"]);
  await page.getByRole("button", { name: "Mover", exact: true }).press("Enter");
  await expect(page.getByRole("button", { name: "Opções da foto: Foto 3" })).toBeFocused();
  expect(await alts(page, "Foto principal")).toEqual(["Foto 3"]);
  expect(await alts(page, "Galeria")).toEqual(["Foto 1"]);
  await expect.poll(() => stored(state).photosPlaced).toBe(true);
  expect(
    stored(state)
      .photos.map((item) => item.assetId)
      .sort(),
  ).toEqual([1, 2, 3, 4].map(id));
});

test("dragging moves a photo, swaps with the one there and reorders the gallery", async ({
  page,
  context,
}) => {
  await open(page, context, draftWith([photo(1), photo(2), photo(3), photo(4)]));
  const tile = (name: string) => page.getByRole("button", { name: `Opções da foto: ${name}` });
  const drag = async (from: string, to: ReturnType<typeof tile>) => {
    const grip = page.getByTestId(`grip-${from}`);
    await grip.scrollIntoViewIfNeeded();
    const a = await grip.boundingBox();
    const b = await to.boundingBox();
    if (!a || !b) throw new Error("not on screen");
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + 20, a.y + 20, { steps: 3 });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
    await page.mouse.up();
  };
  await page.setViewportSize({ width: 1280, height: 1600 });
  await drag(id(3), tile("Foto 1"));
  await expect.poll(() => alts(page, "Foto principal")).toEqual(["Foto 3"]);
  expect(await alts(page, "Galeria")).toEqual(["Foto 2", "Foto 1", "Foto 4"]);
  await expect(page.getByText("Foto movida para Foto principal.")).toBeAttached();
  // Forwards it lands after the photo it is dropped on.
  await drag(id(2), tile("Foto 4"));
  await expect.poll(() => alts(page, "Galeria")).toEqual(["Foto 1", "Foto 4", "Foto 2"]);
  // Dropped nowhere, it stays.
  const grip = await page.getByTestId(`grip-${id(1)}`).boundingBox();
  if (!grip) throw new Error("not on screen");
  await page.mouse.move(grip.x + 5, grip.y + 5);
  await page.mouse.down();
  await page.mouse.move(5, 5, { steps: 5 });
  await page.mouse.up();
  expect(await alts(page, "Galeria")).toEqual(["Foto 1", "Foto 4", "Foto 2"]);
});

test("a finger drags by the handle only, so the page still scrolls", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 360, height: 920 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await open(page, context, draftWith([photo(1), photo(2)]));
  const grip = page.getByTestId(`grip-${id(2)}`);
  await expect(grip).toHaveCSS("touch-action", "none");
  const picture = page.getByRole("button", { name: "Opções da foto: Foto 2" });
  await expect(picture).not.toHaveCSS("touch-action", "none");
  await grip.scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    const top = document.querySelector('[data-place="hero"]')?.getBoundingClientRect().top ?? 0;
    window.scrollBy({ top: top - 120, behavior: "instant" });
  });
  const a = await grip.boundingBox();
  const b = await page.getByRole("button", { name: "Opções da foto: Foto 1" }).boundingBox();
  if (!a || !b) throw new Error("not on screen");
  const cdp = await context.newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  await touch("touchStart", a.x + a.width / 2, a.y + a.height / 2);
  for (let step = 1; step <= 8; step++)
    await touch(
      "touchMove",
      a.x + ((b.x + b.width / 2 - a.x) * step) / 8,
      a.y + ((b.y + b.height / 2 - a.y) * step) / 8,
    );
  await touch("touchEnd");
  await expect.poll(() => alts(page, "Foto principal")).toEqual(["Foto 2"]);
  expect(await alts(page, "Galeria")).toEqual(["Foto 1"]);
  // Phones get the camera too, not only the gallery.
  await expect(page.locator('input[type="file"][capture="environment"]').first()).toBeAttached();
  await expect(page.getByText("Tirar foto").first()).toBeVisible();
  await context.close();
});

test("a photo sent to a place stays there, and typing during the upload is kept", async ({
  page,
  context,
}) => {
  const state = await open(page, context, draftWith([photo(1), photo(2, { use: "galeria" })]));
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/storage/v1/object/site-uploads/**", async (route) => {
    await held;
    await route.fallback();
  });
  await place(page, "Sobre").getByLabel("Enviar foto").setInputFiles(file("equipe.jpg"));
  await place(page, "Galeria").getByRole("button", { name: "Opções da foto: Foto 2" }).click();
  await page.getByLabel("O que aparece na foto").fill("Balcão novo");
  release();
  await expect(place(page, "Sobre").getByRole("img")).toHaveCount(1);
  // Its options do not close the ones being typed in.
  await expect(page.getByLabel("O que aparece na foto")).toBeFocused();
  expect(await alts(page, "Galeria")).toEqual(["Balcão novo"]);
  await expect
    .poll(() => stored(state).photos.map((item) => item.use))
    .toEqual(["hero", "sobre", "galeria"]);
});

test("a photo just sent brings a hint and the correction, which can be turned off (E64)", async ({
  page,
  context,
}) => {
  const state = await open(page, context, draftWith([photo(2, { use: "antes" })]));
  await page.getByText("Como tirar boas fotos com o celular").click();
  await expect(page.getByText(/^Boas ideias para o seu negócio: .+\.$/)).toBeVisible();
  await place(page, "Foto principal").getByLabel("Enviar foto").setInputFiles(file("balcao.jpg"));
  const options = place(page, "Foto principal").locator("[data-options]");
  await expect(options.getByText(/^(Foto pequena|Ficou|Parece tremida)/)).toBeVisible();
  const adjust = options.getByLabel(/^Ajustar luz, cor e corte no site/);
  await expect(adjust).toBeChecked();
  const sent = () => (stored(state).photos as { use?: string; adjust?: boolean }[])[0]?.adjust;
  await expect.poll(sent).toBe(true);
  if (process.env.E2E_SCREENSHOTS)
    await options.screenshot({
      path: `${process.env.E2E_SCREENSHOTS}/foto-${page.viewportSize()?.width}.png`,
    });
  await adjust.uncheck();
  await expect.poll(sent).toBe(false);
  // A before and after is compared: it is never corrected.
  await page.getByRole("button", { name: "Opções da foto: Foto 2" }).click();
  await expect(page.getByLabel("Lugar no site")).toBeVisible();
  await expect(page.getByLabel(/^Ajustar luz/)).toHaveCount(0);
});

test("the confirmations stay folded, and a missing one is marked on the photo", async ({
  page,
  context,
}) => {
  await open(page, context, draftWith([photo(1)]));
  await page.getByRole("button", { name: "Opções da foto: Foto 1" }).click();
  await expect(page.getByLabel("Aparecem pessoas nesta foto")).toBeHidden();
  await page.getByText("Pessoas na foto").click();
  await page.getByLabel("Aparecem pessoas nesta foto").check();
  await expect(place(page, "Foto principal").getByText("Falta autorização").first()).toBeVisible();
  await page.getByLabel("As pessoas da foto autorizaram o uso da imagem.").check();
  await expect(place(page, "Foto principal").getByText("Falta autorização")).toHaveCount(0);
});

test("an item gets one photo, the team asks for the consent, prices have none", async ({
  page,
  context,
}) => {
  const state = await open(
    page,
    context,
    draftWith([], {
      business: { ...padaria.business, category: "outro" },
      pages: ["equipe"],
      content: {
        services: [{ name: "Troca de sola" }, { name: "Costura" }],
        team: [{ name: "Ana" }],
      },
    }),
  );
  const block = (name: string) => page.getByRole("group", { name });
  const row = (n: number) => block("Serviços").locator(`[data-row="${n}"]`);
  await row(1).getByLabel("Enviar foto").setInputFiles(file("costura.jpg"));
  await expect(row(1).getByRole("button", { name: "Remover a foto" })).toBeVisible();
  // The row above goes; the photo stays with its item.
  await page.getByRole("button", { name: "Remover serviço 1" }).click();
  await expect(row(0).getByLabel("Nome")).toHaveValue("Costura");
  await expect(row(0).getByRole("button", { name: "Remover a foto" })).toBeVisible();

  // A photo still on its way is not left behind.
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/storage/v1/object/site-uploads/**", async (route) => {
    await held;
    await route.fallback();
  });
  await block("Equipe").getByLabel("Enviar foto").setInputFiles(file("ana.jpg"));
  await expect(block("Equipe").getByText("Enviando a foto…")).toBeVisible();
  const next = page.getByRole("button", { name: "Próximo: contato" });
  await next.click();
  await expect(page.locator("#step-problem")).toHaveText("Espere a foto terminar de enviar.");
  release();
  await expect(block("Equipe").getByRole("button", { name: "Remover a foto" })).toBeVisible();
  await next.click();
  await expect(page.locator("#step-problem")).toHaveText(
    "Confirme que cada pessoa da equipe autorizou o uso da foto.",
  );
  await block("Equipe").getByLabel("Essa pessoa autorizou o uso da foto.").check();
  await expect
    .poll(() => {
      const content = state.draft.content as {
        services: { name: string; photo?: object }[];
        team: { photo?: { peopleConsent?: boolean } }[];
      };
      return [content.services[0]?.name, !!content.services[0]?.photo, content.team[0]?.photo];
    })
    .toEqual(["Costura", true, expect.objectContaining({ peopleConsent: true })]);

  // Removing the photo removes the file.
  await row(0).getByRole("button", { name: "Remover a foto" }).click();
  await expect.poll(() => state.removed).toHaveLength(1);
  await expect(row(0).getByLabel("Enviar foto")).toBeAttached();
});

test("two items whose uploads end together keep both photos", async ({ page, context }) => {
  const state = await open(
    page,
    context,
    draftWith([], { content: { services: [{ name: "Troca de sola" }, { name: "Costura" }] } }),
  );
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/storage/v1/object/site-uploads/**", async (route) => {
    await held;
    await route.fallback();
  });
  const row = (n: number) =>
    page.getByRole("group", { name: "Serviços" }).locator(`[data-row="${n}"]`);
  await row(0).getByLabel("Enviar foto").setInputFiles(file("sola.jpg"));
  await row(1).getByLabel("Enviar foto").setInputFiles(file("costura.jpg"));
  await expect(page.getByText("Enviando a foto…")).toHaveCount(2);
  release();
  await expect
    .poll(() =>
      (state.draft.content as { services: { photo?: object }[] }).services.map((s) => !!s.photo),
    )
    .toEqual([true, true]);
});

test("the photo controls pass axe and have 44px touch areas", async ({ page, context }) => {
  await open(
    page,
    context,
    draftWith([photo(1), photo(2), photo(3, { showsPeople: true })], {
      content: {
        services: [{ name: "Troca de sola", photo: photo(10) }],
        photos: [photo(1), photo(2), photo(3, { showsPeople: true })],
      },
    }),
  );
  await page.getByRole("button", { name: "Opções da foto: Foto 3" }).click();
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
  expect(await findSmallTargetsWhileScrolling(page)).toEqual([]);
});
