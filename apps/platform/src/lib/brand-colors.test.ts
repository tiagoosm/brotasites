import { describe, expect, it } from "vitest";
import { yourColors } from "./brand-colors";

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
