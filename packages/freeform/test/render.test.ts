import type { SiteConfig13 } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import { brandProblems, contentOf, missingContent, readTokens, renderPage } from "../src/index.js";
import { colors, drawing, exampleConfig, links, photosOf, tokens } from "./fixture.js";

const render = (config: SiteConfig13, over: Partial<typeof drawing> = {}) => {
  const used = { ...drawing, ...over };
  const content = contentOf(config, { photos: photosOf(config), texts: used.texts });
  const page = renderPage(used, { content, links, title: "Padaria do Zé" });
  return { ...page, missing: missingContent(page, content, links) };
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
      "<h1>Bom dia</h1>",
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
