import { describe, expect, it } from "vitest";
import { bestCategoryFor, normalizeSearch, searchCategories } from "../../src/v1.2/index.js";

const top = (query: string) => searchCategories(query)[0]?.id;

describe("category search (E56)", () => {
  it("normalizes accents, case and punctuation", () => {
    expect(normalizeSearch("  Açaí, SORVETERIA! ")).toBe("acai sorveteria");
  });

  it("finds a category by a synonym", () => {
    expect(top("muay thai")).toBe("muay-thai");
    expect(top("boxe tailandês")).toBe("muay-thai");
    expect(top("cabeleireira")).toBe("salao-beleza");
    expect(top("dog walker")).toBe("adestrador-passeador");
  });

  it("ignores accents typed or missing", () => {
    expect(top("acai")).toBe("acai-sorveteria");
    expect(top("ótica")).toBe("otica");
    expect(top("otica")).toBe("otica");
  });

  it("tolerates a typo", () => {
    expect(top("barbaria")).toBe("barbearia");
    expect(top("crosfit")).toBe("crossfit");
    expect(top("jiujitsu")).toBe("jiu-jitsu");
    expect(top("pizaria")).toBe("pizzaria");
  });

  it("matches the start of a word while typing", () => {
    expect(top("padar")).toBe("padaria");
    expect(searchCategories("escolinha de fut").map((c) => c.id)).toContain("escolinha-futebol");
  });

  it("ranks a label hit above a synonym hit", () => {
    expect(top("yoga")).toBe("yoga");
    expect(top("pilates")).toBe("pilates-personal");
  });

  it("returns nothing for gibberish and empty text", () => {
    expect(searchCategories("")).toEqual([]);
    expect(searchCategories("xqzwv")).toEqual([]);
  });

  it("caps the number of results", () => {
    expect(searchCategories("loja", { limit: 5 }).length).toBeLessThanOrEqual(5);
  });

  it("picks the best category from a free description", () => {
    expect(bestCategoryFor("Dou aulas de muay thai para adultos no bairro")?.id).toBe("muay-thai");
    expect(bestCategoryFor("Faço bolos de aniversário por encomenda")?.id).toBe("confeitaria");
    expect(bestCategoryFor("blá blá")).toBeUndefined();
  });

  it("ignores words for the kind of place", () => {
    expect(bestCategoryFor("Studio de crossfit")?.id).toBe("crossfit");
    expect(top("studio de pilates")).toBe("pilates-personal");
  });
});
