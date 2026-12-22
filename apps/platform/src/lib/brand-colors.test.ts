import { describe, expect, it } from "vitest";
import { brandNote, holdsBrandColors, yourColors } from "./brand-colors";

// E57 PR 1: "Suas cores" on the choice screen, with a note when a color cannot be text.
const light = { background: "#FFFFFF", primary: "#6B1E1E", accent: "#111111" };

describe("yourColors", () => {
  it("lists the chosen colors once, uppercase, in order", () => {
    expect(yourColors(["#6b1e1e", "#111111", "#6B1E1E"], light).map((c) => c.hex)).toEqual([
      "#6B1E1E",
      "#111111",
    ]);
  });

  it("says a pale primary goes in bands and buttons, with text on top", () => {
    const [yellow] = yourColors(["#FFE500"], light);
    expect(yellow?.note).toBe("Aparece em faixas e botões, com o texto por cima.");
  });

  it("says a pale second or third color is only a detail", () => {
    const colors = yourColors(["#6B1E1E", "#F7F7F7"], light);
    expect(colors[0]?.note).toBeUndefined();
    expect(colors[1]?.note).toBe("Aparece só em detalhes, para o texto continuar fácil de ler.");
  });

  it("is empty when the client chose no colors", () => {
    expect(yourColors([], light)).toEqual([]);
  });
});

// E57 PR 1: a direction drawn before E57 moved the hue; its card must not say "Suas cores".
describe("holdsBrandColors", () => {
  const palette = { background: "#FFFFFF", primary: "#6B1E1E", accent: "#111111" };
  it("is true when the primary (and the accent, with 2 colors) are the chosen ones", () => {
    expect(holdsBrandColors(["#6b1e1e"], palette)).toBe(true);
    expect(holdsBrandColors(["#6B1E1E", "#111111", "#F2C230"], palette)).toBe(true);
  });
  it("is false for a moved primary or accent, or no chosen colors", () => {
    expect(holdsBrandColors(["#2F6B3F"], palette)).toBe(false);
    expect(holdsBrandColors(["#6B1E1E", "#F2C230"], palette)).toBe(false);
    expect(holdsBrandColors([], palette)).toBe(false);
  });
});

// E59 PR 2: the other two directions do not hold every color; their cards say what they did.
describe("brandNote", () => {
  const palette = { background: "#6B1E1E", primary: "#F2C230", accent: "#A3B55A" };
  it("says the evolved direction uses close tones", () => {
    expect(brandNote("evolucao", ["#DC2626"], palette)).toBe(
      "Parte das suas cores, em outros tons.",
    );
  });
  it("names the client's color on the page or in the highlights of the third", () => {
    expect(brandNote("contraste", ["#6b1e1e", "#F2C230"], palette)).toBe(
      "#6B1E1E no fundo do site e #F2C230 nos destaques.",
    );
    expect(brandNote("contraste", ["#6B1E1E"], palette)).toBe("#6B1E1E no fundo do site.");
    expect(brandNote("contraste", ["#111111", "#F2C230"], palette)).toBe(
      "#F2C230 nos destaques, sobre um fundo novo.",
    );
  });
  it("says nothing without chosen colors or when none is there", () => {
    expect(brandNote("evolucao", [], palette)).toBeUndefined();
    expect(brandNote("contraste", ["#111111"], palette)).toBeUndefined();
    expect(brandNote("fiel-a-marca", ["#111111"], palette)).toBeUndefined();
  });
});
