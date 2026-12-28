import type { SiteConfig13 } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import {
  brandProblems,
  contentOf,
  linksOf,
  missingContent,
  missingOnInnerPage,
  paragraphs,
  readTokens,
  renderPage,
} from "../src/index.js";
import { colors, drawing, exampleConfig, links, photosOf, tokens } from "./fixture.js";

/** The text again as it was before it was cut to move (motion.test.ts). */
const whole = (html: string) => html.replace(/<\/?span[^>]*>/g, "");

const render = (config: SiteConfig13, over: Partial<typeof drawing> = {}) => {
  const used = { ...drawing, ...over };
  const content = contentOf(config, { photos: photosOf(config), texts: used.texts });
  const page = renderPage(used, { content, links, title: "Padaria do Zé" });
  return {
    ...page,
    // The marks of the title fitter are not what these tests are about.
    html: whole(page.html).replace(/ data-fit="\d+"/g, ""),
    missing: missingContent(page, content, links),
  };
};

describe("renderPage", () => {
  it("fills the example site without a problem", () => {
    const page = render(exampleConfig());
    expect(page.problems).toEqual([]);
    expect(page.missing).toEqual([]);
    expect(page.html).toContain("<h3>Pães artesanais</h3>");
    expect(page.html).toContain("Segunda a sexta");
    expect(page.html).toContain('href="/cardapio/"');
    expect(page.css.indexOf("@layer site")).toBeLessThan(page.css.lastIndexOf("overflow-x:clip"));
  });

  it("follows every kind of edit the client makes, with the same drawing", () => {
    const edits: [name: string, edit: (config: SiteConfig13) => void, shows: string][] = [
      ["name", (c) => (c.business.name = "Padaria da Ana"), "<p>Padaria da Ana</p>"],
      ["address", (c) => (c.business.address.number = "987"), "Rua das Flores, 987"],
      ["hours", (c) => (c.business.openingHours = { mode: "always", rules: [] }), "24 horas"],
      [
        "text",
        (c) => {
          const about = c.sections.find((s) => s.id === "sobre");
          if (about?.id === "sobre") about.content.text = "Outra história.";
        },
        "Outra história.",
      ],
      [
        "new item with a price",
        (c) => {
          const services = c.sections.find((s) => s.id === "servicos");
          if (services?.id === "servicos")
            services.content.items.push({
              name: "Sonho",
              price: "R$ 7,50",
            });
        },
        "<h3>Sonho</h3><strong>R$ 7,50</strong>",
      ],
    ];
    for (const [name, edit, shows] of edits) {
      const config = exampleConfig();
      edit(config);
      const page = render(config);
      expect(page.html, name).toContain(shows);
      expect(page.problems, name).toEqual([]);
    }
  });

  it("changes a text the AI wrote, a color and a photo without another drawing", () => {
    const config = exampleConfig();
    expect(render(config, { texts: { ...drawing.texts, opening: "Bom dia" } }).html).toContain(
      ">Bom dia</h1>",
    );
    const recolored = { ...tokens, colors: { ...colors, primary: "#166534" } };
    expect(render(config, { tokens: recolored }).css).toContain("--primary:#166534");
    const without = structuredClone(config);
    for (const section of without.sections) {
      if ("image" in section.content) (section.content as { image: unknown }).image = null;
      if (section.id === "galeria") section.content.images = [];
    }
    expect(render(without).html).not.toContain("<img");
  });

  it("says what the page forgot", () => {
    const { missing } = render(exampleConfig(), { html: "<main></main>" });
    expect(missing.map((item) => item.detail).join()).toMatch(/services.*hours.*business\.name/);
  });
});

describe("what the first real page got wrong (Bruto Burger)", () => {
  const menu = `<section id="abertura"><h1 data-text="page.title"></h1></section>
<section data-each="page.groups"><h2 data-if="item.name" data-text="item.name"></h2>
<div data-each="item.items"><h3 data-text="item.name"></h3><a data-link="whatsapp:item" data-text="text.order"></a></div></section>`;
  const inner = (config: SiteConfig13, html: string, page = "cardapio") => {
    const texts = { order: "Pedir" };
    const content = contentOf(config, { photos: photosOf(config), texts, page });
    const real = linksOf(config);
    const out = renderPage({ ...drawing, texts, html }, { content, links: real, title: "Zé" });
    return { ...out, missing: missingOnInnerPage(out, content, real) };
  };

  it("groups the items by category and orders each one by WhatsApp", () => {
    const page = inner(exampleConfig(), menu);
    expect([...page.problems, ...page.missing]).toEqual([]);
    const names = [...page.html.matchAll(/<h2[^>]*>([^<]+)/g)].map((match) => match[1]);
    expect(names.length).toBeGreaterThan(1);
    expect(new Set(names).size).toBe(names.length);
    const item = page.html.match(/<h3[^>]*>([^<]+)<\/h3>/)?.[1] ?? "";
    expect(page.html).toContain(
      `aria-label="Pedir: ${item}" href="https://wa.me/5535999990000?text=${encodeURIComponent(`Olá! Quero pedir: ${item}`)}"`,
    );
  });

  it("refuses a menu without the order link or without its categories", () => {
    const say = (html: string) =>
      inner(exampleConfig(), html)
        .missing.map((item) => item.detail)
        .join();
    expect(say(menu.replace("whatsapp:item", "whatsapp"))).toContain("whatsapp:item in each item");
    expect(say('<section data-each="page.groups"></section>')).toContain("page.groups, its items");
  });

  it("asks instead of ordering where nothing is ordered, and has no link without WhatsApp", () => {
    const config = exampleConfig();
    config.business.family = "health";
    expect(linksOf(config)["whatsapp:item"]).toContain(encodeURIComponent("Quero saber mais"));
    config.business.contact.whatsapp = undefined;
    const page = inner(config, menu);
    expect(page.html).not.toContain("wa.me");
    expect(page.missing).toEqual([]);
  });

  it("cuts a wall of text at its own sentences and loses no word", () => {
    const wall = "Hamburgueria artesanal com blends moídos na casa e pão assado no dia. "
      .repeat(9)
      .trim();
    const parts = paragraphs(wall);
    expect(parts.length).toBeGreaterThan(1);
    expect(Math.max(...parts.map((part) => part.length))).toBeLessThan(400);
    expect(parts.join(" ")).toBe(wall);
    expect(paragraphs("Curto.\n\nOutro.")).toEqual(["Curto.", "Outro."]);
    expect(paragraphs(undefined)).toEqual([]);
  });

  it("only opens the story on the home page when it has a page of its own", () => {
    const config = exampleConfig();
    const about = config.pages.find((page) => page.id === "sobre");
    if (about?.id !== "sobre") throw new Error("the example has an about page");
    about.content.history = "Uma frase da história da casa. ".repeat(20).trim();
    const home = contentOf(config, { photos: new Map(), texts: {} });
    expect(home.about).toHaveLength(1);
    const page = contentOf(config, { photos: new Map(), texts: {}, page: "sobre" }).page;
    expect((page as { text: unknown[] }).text.length).toBeGreaterThan(2);
  });

  it("keeps a short list on the home page instead of a page of its own", () => {
    const config = exampleConfig();
    const menuPage = config.pages.find((page) => page.id === "cardapio");
    if (menuPage?.id !== "cardapio") throw new Error("the example has a menu");
    menuPage.content.items = menuPage.content.items.slice(0, 3);
    const content = contentOf(config, { photos: new Map(), texts: {} });
    expect(content.more).toHaveProperty("cardapio.groups");
    expect(linksOf(config)).not.toHaveProperty("page:cardapio");
    const { missing } = render(config);
    expect(missing.map((item) => item.detail).join()).toContain("more.cardapio.groups");
  });

  it("adds the floating WhatsApp button when the client keeps it on", () => {
    const content = contentOf(exampleConfig(), { photos: new Map(), texts: drawing.texts });
    const page = (floatingWhatsApp: boolean, real = links) =>
      renderPage(drawing, { content, links: real, title: "Zé", floatingWhatsApp });
    expect(page(true).html).toMatch(/class="bs-float" href="https:\/\/wa\.me/);
    expect(page(true).css).toContain(".bs-float{position:fixed");
    expect(page(false).html).not.toContain("bs-float");
    expect(page(true, { home: "/" }).html).not.toContain("bs-float");
  });
});

describe("tokens", () => {
  it("refuses colors that do not read and fonts we do not have", () => {
    const { tokens: none, problems } = readTokens({
      colors: { ...colors, muted: "#E7E5E4" },
      fonts: { title: "Comic Sans", body: "manrope" },
    });
    expect(none).toBeUndefined();
    expect(problems.map((item) => item.detail).join()).toMatch(/fonts\.title/);
    expect(
      readTokens({
        colors: { ...colors, muted: "#E7E5E4" },
        fonts: { title: "sora", body: "sora" },
      }).problems[0]?.detail,
    ).toMatch(/muted on background/);
  });

  it("holds each direction to the client's colors", () => {
    const brand = ["#B45309", "#78350F"];
    const green = { ...tokens, colors: { ...colors, primary: "#166534", accent: "#14532D" } };
    for (const direction of ["fiel-a-marca", "evolucao", "contraste"] as const) {
      expect(brandProblems(direction, brand, tokens), direction).toEqual([]);
      expect(brandProblems(direction, brand, green), direction).toHaveLength(1);
      expect(brandProblems(direction, [], green), direction).toEqual([]);
    }
  });
});
