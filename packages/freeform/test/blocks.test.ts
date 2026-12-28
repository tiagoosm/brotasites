import {
  planPages,
  siteConfig13Schema,
  textFields,
  withClientEdits,
} from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import {
  blocksFor,
  contentOf,
  type DrawnPage,
  homeOf,
  innerOf,
  innerPageOf,
  isOrdered,
  linksOf,
  missingBlocks,
  missingContent,
  missingInnerBlocks,
  pageHtml,
  renderPage,
  storeHome,
  storeInner,
} from "../src/index.js";
import { exampleConfig, photosOf, tokens } from "./fixture.js";

const config = exampleConfig();
const photos = photosOf(config);
const home: DrawnPage = {
  sentence: "Uma frase.",
  tokens,
  texts: { opening: "Pão quente", call: "Encomendar", menu: "Menu", since: "Desde" },
  css: ".a{color:var(--text)}",
  header: `<header><a href="#abertura" data-text="text.menu"></a><a href="#servicos" data-text="text.call"></a></header>`,
  main: `<section id="abertura"><h1 data-text="text.opening"></h1><a data-link="whatsapp" data-text="text.call"></a></section>`,
  footer: `<footer><small data-text="text.since"></small></footer>`,
};
const render = (
  page: DrawnPage,
  options: Partial<Parameters<typeof renderPage>[1]> = {},
  id?: string,
) =>
  renderPage(
    { ...page, html: pageHtml(page) },
    {
      content: contentOf(config, { photos, texts: page.texts, ...(id ? { page: id } : {}) }),
      links: linksOf(config),
      title: config.business.name,
      ...options,
    },
  );
const content = contentOf(config, { photos, texts: home.texts });

describe("our own blocks", () => {
  it("show everything a drawing has no place for", () => {
    const missing = missingBlocks(render(home), content, linksOf(config));
    expect(missing).toEqual(expect.arrayContaining(["services", "faq", "contact", "pages"]));
    const whole = { ...home, main: `${home.main}\n${blocksFor(missing, isOrdered)}` };
    const page = render(whole);
    expect(page.problems).toEqual([]);
    expect(missingContent(page, content, linksOf(config))).toEqual([]);
    expect(page.html.replace(/<\/?span[^>]*>/g, "")).toContain("Perguntas frequentes");
    expect(page.css).toContain(".bs-block{");
    expect(render(home).css).not.toContain(".bs-block{");
  });

  it("make a whole page of any kind the site has", () => {
    const pages = planPages(config).filter((item) => item.mode === "page" && item.id !== "inicio");
    expect(pages.length).toBeGreaterThan(0);
    for (const { id } of pages) {
      const page = render(innerPageOf(home, { ordered: isOrdered(id) }), { homeUrl: "/" }, id);
      const own = contentOf(config, { photos, texts: home.texts, page: id });
      expect(page.problems, id).toEqual([]);
      expect(missingInnerBlocks(page, own, linksOf(config)), id).toEqual([]);
      expect(page.html.match(/<h1/g), id).toHaveLength(1);
    }
  });

  it("say the page comes with the publication, in the preview", () => {
    const page = render(
      innerPageOf(home, { ordered: true, soon: true }),
      { preview: true },
      "cardapio",
    );
    expect(page.html).toContain("fica pronta quando o site for publicado");
    expect(page.html).toContain("Prévia do seu site");
    expect(page.html).not.toMatch(/href="https:\/\/wa\.me/);
    expect(page.html).toContain('aria-disabled="true"');
    expect(page.html).not.toContain("bs-float");
    expect(render(home).html).toContain("https://wa.me/");
  });
});

describe("links to a section", () => {
  it("leave with the section on the home page, and go to the home page from an inner one", () => {
    expect(render(home).html).not.toContain('href="#servicos"');
    expect(render(home).html).toContain('href="#abertura"');
    const inner = {
      ...home,
      main: '<section id="abertura"><h1 data-text="page.title"></h1></section>',
    };
    expect(render(inner, { homeUrl: "/s/t/" }, "cardapio").html).toContain('href="/s/t/#servicos"');
  });
});

describe("a stored drawing", () => {
  const inner: DrawnPage = {
    ...home,
    texts: { ...home.texts, line: "Feito cedo" },
    css: `${home.css}\n.b{color:var(--muted)}`,
    main: '<section id="abertura"><h1 data-text="page.title"></h1><p data-text="text.line"></p></section>',
  };
  const drawing = storeInner(storeHome(home), "cardapio", inner);

  it("comes back as it was, without repeating the home page", () => {
    expect(homeOf(drawing)).toEqual(home);
    expect(innerOf(drawing, "cardapio")).toEqual(inner);
    expect(drawing.pages.cardapio?.texts).toEqual({ line: "Feito cedo" });
    expect(innerOf(drawing, "sobre")).toBeUndefined();
  });

  it("is part of a valid site, and the client edits its sentences", () => {
    const site = siteConfig13Schema.parse({ ...config, drawing });
    const fields = textFields(site);
    const named = (path: string) => fields.find((field) => field.path === path);
    expect(named("drawing.texts.opening")).toMatchObject({
      group: "Topo da página",
      label: "Título principal",
      value: "Pão quente",
      optional: false,
    });
    expect(named("drawing.texts.call")?.group).toBe("Menu");
    expect(named("drawing.pages.cardapio.texts.line")?.value).toBe("Feito cedo");
    // What a drawn page does not show is not offered.
    expect(fields.some((field) => field.path.startsWith("sections.hero"))).toBe(false);
    const edited = withClientEdits(site, {
      edits: {
        texts: {
          "drawing.texts.opening": "Pão às seis",
          "drawing.pages.cardapio.texts.line": "",
          "drawing.texts.call": " ",
        },
      },
    });
    expect(edited.drawing?.texts).toMatchObject({ opening: "Pão às seis", call: "Encomendar" });
    expect(edited.drawing?.pages.cardapio?.texts.line).toBe("");
    expect(edited.ai.userEditedFields).toContain("drawing.texts.opening");
    expect(siteConfig13Schema.safeParse(edited).success).toBe(true);
  });
});

it("a section whose lists are all empty leaves with its title, and one with facts stays", () => {
  const section = (id: string, inside: string) =>
    `<section id="${id}"><h2 data-text="text.since"></h2>${inside}</section>`;
  const gone = render({
    ...home,
    main: `${home.main}${section("promo", '<ul><li data-each="more.promocoes.groups" data-text="item.name"></li></ul>')}${section("onde", '<p data-text="business.city"></p>')}`,
  });
  expect(gone.html).not.toContain('id="promo"');
  expect(gone.html).toContain('id="onde"');
  expect(gone.problems.filter((item) => item.kind === "slot")).toEqual([]);
});
