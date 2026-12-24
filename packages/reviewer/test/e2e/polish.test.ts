import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { iconSvg } from "@brotasites/schema";
import { afterAll, describe, expect, it } from "vitest";
import { checkInBrowser, type PolishIssue } from "../../src/index.js";

// E63: each polish check on a hand-made page with the defect, and on the same page without it.

const dirs: string[] = [];
afterAll(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

const base = `body{margin:0;font:16px/1.5 sans-serif}h1,h2,h3,p,ul{margin:0;padding:0}li{list-style:none}
.container{max-width:1000px;margin:0 auto;padding:0 20px}.btn,.service-order{display:inline-block}`;

async function polish(
  body: string,
  options: { css?: string; family?: string; width?: number; head?: string } = {},
): Promise<PolishIssue[]> {
  const dir = await mkdtemp(join(tmpdir(), "brotasites-polish-"));
  dirs.push(dir);
  await writeFile(
    join(dir, "index.html"),
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Teste</title>
<style>.btn,.service-order{border-radius:12px}${base}${options.css ?? ""}</style>${options.head ?? ""}</head><body>${body}</body></html>`,
  );
  const result = await checkInBrowser(dir, {
    widths: [options.width ?? 1280],
    screenshotWidths: [],
    polish: { family: options.family ?? "automotive" },
  });
  return result.metrics[0]?.polish ?? [];
}

const section = (id: string, title: string, body: string, label = "", css = "") =>
  `<section id="${id}" class="${css}"><div class="container"><header class="section-head">${
    label ? `<p class="label">${label}</p>` : ""
  }<h2 class="section-title">${title}</h2></header>${body}</div></section>`;
const main = (...parts: string[]) => `<main><h1>Oficina do Tonho</h1>${parts.join("")}</main>`;
const wa = (text = "") => `https://wa.me/5535999990000${text}`;

const checks = (issues: PolishIssue[]) => issues.map((item) => `${item.check}@${item.where}`);

describe("polish checks (E63)", () => {
  it("finds food icons only outside food", async () => {
    const page = main(
      section("servicos", "Serviços", `<div><svg>${iconSvg("cake")}</svg><h3>Freios</h3></div>`),
    );
    expect(checks(await polish(page))).toEqual(["icon-family@servicos"]);
    expect(await polish(page, { family: "food" })).toEqual([]);
  });

  it("finds a tag of another trade and one that repeats the title", async () => {
    const menu = main(section("servicos", "Serviços", "<p>Corte</p>", "Cardápio"));
    expect(checks(await polish(menu))).toEqual(["label-family@servicos"]);
    expect(await polish(menu, { family: "food" })).toEqual([]);
    const twice = main(section("galeria", "Fotos", "<p>Corte</p>", "Fotos"));
    expect(checks(await polish(twice))).toEqual(["label-repeats@galeria"]);
  });

  it("finds a teaser that names nothing", async () => {
    const link = '<p class="teaser"><a class="btn" href="/servicos/">Ver todos os serviços</a></p>';
    const empty = main(section("servicos", "Serviços", link, "", "teaser-section"));
    expect(checks(await polish(empty))).toEqual(["empty-teaser@servicos"]);
    const full = main(
      section("servicos", "Serviços", `<ul><li>Freios</li></ul>${link}`, "", "teaser-section"),
    );
    expect(await polish(full)).toEqual([]);
  });

  it("finds the same sentence in three sections, not in two", async () => {
    const say = (id: string) => section(id, id, "<p>Corte feminino.</p>");
    expect(checks(await polish(main(say("a"), say("b"), say("c"))))).toEqual([
      "repeated-text@page",
    ]);
    expect(await polish(main(say("a"), say("b")))).toEqual([]);
    // The markup of Words.astro: the text once for screen readers and once split in words.
    const split =
      '<p><span class="sr-only">Corte feminino.</span><span aria-hidden="true"><span>Corte</span> <span>feminino.</span></span></p>';
    expect(checks(await polish(main(say("a"), say("b"), section("c", "c", split))))).toEqual([
      "repeated-text@page",
    ]);
  });

  it("finds a title off its content's edge, and leaves a centered one", async () => {
    const page = main(section("sobre", "Quem somos", "<p>Texto da oficina</p>"));
    const css = ".section-head{padding-left:18px}";
    expect(checks(await polish(page, { css }))).toEqual(["title-align@sobre"]);
    expect(await polish(page)).toEqual([]);
    expect(await polish(page, { css: `${css}.section-title{text-align:center}` })).toEqual([]);
    const ribbon = '<div class="ribbon" aria-hidden="true">Oficina</div><p>Texto da oficina</p>';
    const decorated = main(section("diferenciais", "Diferenciais", ribbon));
    expect(await polish(decorated, { css: ".ribbon{margin-inline:-32px}" })).toEqual([]);
  });

  it("finds a centered closing button under a title that is not centered", async () => {
    const page = main(
      section(
        "cta-final",
        "Vamos conversar?",
        '<div class="mid"><a class="btn" href="#x">Ligar</a></div>',
      ),
    );
    const css = ".mid{text-align:center}";
    expect(checks(await polish(page, { css }))).toEqual(["button-align@cta-final"]);
    expect(await polish(page, { css: `${css}.section-title{text-align:center}` })).toEqual([]);
    expect(await polish(page)).toEqual([]);
  });

  it("finds a button stretched past its content", async () => {
    const page = main(
      section("servicos", "Serviços", '<a class="service-order" href="#x">Pedir</a>'),
    );
    expect(checks(await polish(page, { css: ".service-order{width:500px}" }))).toEqual([
      "wide-button@servicos",
    ]);
    expect(await polish(page)).toEqual([]);
  });

  it("finds a price stretched across its row, on a phone too", async () => {
    const page = main(section("servicos", "Serviços", '<p class="price-tag">R$ 55</p>'));
    const css = ".price-tag{display:block;width:";
    const stretched = await polish(page, { css: `${css}300px}`, width: 360 });
    expect(checks(stretched)).toEqual(["wide-button@servicos"]);
    expect(await polish(page, { css: `${css}max-content}`, width: 360 })).toEqual([]);
  });

  it("finds a footer name cut by the screen", async () => {
    const page = `${main()}<footer><p class="footer-giant">Ponte Idiomas</p></footer>`;
    const css = "footer{overflow:hidden}.footer-giant{white-space:nowrap;font-size:";
    expect(checks(await polish(page, { css: `${css}300px}` }))).toEqual(["cut-name@footer"]);
    expect(await polish(page, { css: `${css}80px}` })).toEqual([]);
  });

  it.each(["b-gallery", "mosaic"])("finds a photo grid with a hole (%s)", async (name) => {
    const page = main(
      section(
        "galeria",
        "Fotos",
        `<ul class="${name}"><li class="big"></li><li></li><li></li></ul>`,
      ),
    );
    const css = `.${name}{display:grid;grid-template-columns:1fr 1fr 1fr;grid-auto-rows:100px}`;
    expect(checks(await polish(page, { css: `${css}.big{grid-row:span 2}` }))).toEqual([
      "gallery-hole@galeria",
    ]);
    expect(await polish(page, { css })).toEqual([]);
  });

  it("finds a header button in two lines", async () => {
    const page = `<header><a class="header-cta" href="#x">Chamar no WhatsApp</a></header>${main()}`;
    const css = ".header-cta{display:inline-block;width:";
    expect(checks(await polish(page, { css: `${css}100px}`, width: 360 }))).toEqual([
      "header-wrap@header",
    ]);
    expect(await polish(page, { css: `${css}200px}`, width: 360 })).toEqual([]);
  });

  it("finds a WhatsApp link without a message", async () => {
    const link = (href: string) => main(section("contato", "Contato", `<a href="${href}">Zap</a>`));
    expect(checks(await polish(link(wa())))).toEqual(["whatsapp-blank@contato"]);
    expect(await polish(link(wa("?text=Oi")))).toEqual([]);
  });

  it("finds hours and a WhatsApp number missing from the structured data", async () => {
    const page = `${main(`<a href="${wa("?text=Oi")}">Zap</a>`)}<div hidden data-week="[[],[[480,1080]]]"></div>`;
    const ld = (extra: string) => ({
      head: `<script type="application/ld+json">{"@type":"LocalBusiness"${extra}}</script>`,
    });
    expect(checks(await polish(page, ld("")))).toEqual(["data-hours@page", "data-phone@page"]);
    const full = ld(',"telephone":"+55","openingHoursSpecification":[]');
    expect(await polish(page, full)).toEqual([]);
  });

  it("finds a heading that skips a level", async () => {
    expect(checks(await polish("<main><h1>Serviços</h1><h3>Freios</h3></main>"))).toEqual([
      "heading-skip@page",
    ]);
  });

  it("finds a button with square corners", async () => {
    const page = main('<p><a class="btn" href="#x">Chamar no WhatsApp</a></p>');
    const at = (radius: string) => ({ css: `.btn{display:inline-block;border-radius:${radius}}` });
    expect(checks(await polish(page, at("0")))).toEqual(["square-button@page"]);
    expect(await polish(page, at("12px"))).toEqual([]);
    const door = main('<ul><li class="b-door">Freios <a href="#x">Perguntar</a></li></ul>');
    const css = ".b-door{border-radius:0}";
    expect(checks(await polish(door, { css }))).toEqual(["square-button@page"]);
  });

  it("measures nothing unless asked, so the reviewer is the same", async () => {
    const dir = await mkdtemp(join(tmpdir(), "brotasites-polish-"));
    dirs.push(dir);
    await writeFile(join(dir, "index.html"), "<main><h1>Serviços</h1><h3>Freios</h3></main>");
    const result = await checkInBrowser(dir, { widths: [1280], screenshotWidths: [] });
    expect(result.metrics[0]?.polish).toBeUndefined();
  });
});
