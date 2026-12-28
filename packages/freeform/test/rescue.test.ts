import { describe, expect, it } from "vitest";
import {
  type DrawnPage,
  firstSection,
  paletteOf,
  withoutSections,
  withoutTexts,
  withPalette,
} from "../src/index.js";
import { tokens } from "./fixture.js";

const main = `<section id="abertura"><h1 class="t" data-text="text.opening"></h1></section><section id="sobre"><p data-text="text.about"></p></section><section id="faq"></section>`;

describe("what replaces a part that fails (E64)", () => {
  it("takes sections out, never the first screen", () => {
    const left = withoutSections(main, new Set(["abertura", "sobre"]));
    expect(left).toContain('id="abertura"');
    expect(left).toContain('id="faq"');
    expect(left).not.toContain('id="sobre"');
    expect(firstSection(main)).toMatch(/^<section id="abertura">.*<\/section>$/);
  });

  it("empties sentences, and gives the main title the business's name", () => {
    const page = { main, texts: { opening: "O melhor", about: "Nós" } } as unknown as DrawnPage;
    const next = withoutTexts(page, new Set(["opening"]));
    expect(next.main).toContain('<h1 class="t" data-text="business.name">');
    expect(next.texts).toEqual({ opening: "", about: "Nós" });
  });
});

it("changes the client's color everywhere the drawing used it", () => {
  const drawn = { ...tokens, extra: { faixa: tokens.colors.primary, papel: "#FAFAFA" } };
  const next = withPalette(drawn, { ...paletteOf(drawn), primary: "#1D4E89" });
  expect(next.colors.primary).toBe("#1D4E89");
  expect(next.colors.muted).toBe(tokens.colors.muted);
  expect(next.extra).toEqual({ faixa: "#1D4E89", papel: "#FAFAFA" });
});
