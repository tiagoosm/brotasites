import { describe, expect, it } from "vitest";
import {
  blockedTopic,
  categories,
  categoryIds,
  categoryInfo,
  familyInfo,
  isReservedSubdomain,
  reviewLevel,
  riskOf,
} from "../../src/v1.2/index.js";
import legacy from "./legacy-category-families.json" with { type: "json" };

describe("taxonomy 1.2", () => {
  it("has unique category ids that are valid subdomain-style slugs", () => {
    expect(new Set(categoryIds).size).toBe(categoryIds.length);
    for (const id of categoryIds) expect(id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });

  it("reviews regulated health and sensitive categories by a person", () => {
    expect(reviewLevel("dentista")).toBe("mandatory");
    for (const id of ["chaveiro", "guincho", "desentupidora", "advogado", "adega", "outro"]) {
      expect(reviewLevel(id)).not.toBe("standard");
    }
    expect(reviewLevel("padaria")).toBe("standard");
  });

  it("opens reinforced categories only in wave 3", () => {
    for (const category of categories) {
      if (category.review !== "standard") expect(category.wave).toBe(3);
    }
    expect(categories.find((c) => c.id === "padaria")?.wave).toBe(1);
    expect(categories.find((c) => c.id === "idiomas")?.wave).toBe(2);
  });

  it("starts every family's default sections with the hero and ends with contact", () => {
    for (const info of Object.values(familyInfo)) {
      expect(info.defaultSections[0]).toBe("hero");
      expect(info.defaultSections.at(-1)).toBe("contato");
    }
  });
});

describe("categories without limit (E56)", () => {
  it("offers between 400 and 600 categories", () => {
    expect(categories.length).toBeGreaterThanOrEqual(400);
    expect(categories.length).toBeLessThanOrEqual(600);
  });

  it("keeps every id that existed before E56 in the same family", () => {
    for (const [id, family] of Object.entries(legacy as Record<string, string>)) {
      expect(categoryInfo(id)?.family, id).toBe(family);
    }
  });

  it("gives every category synonyms, vocabulary, a button, sections and a risk", () => {
    for (const category of categories) {
      expect(category.synonyms.length, category.id).toBeGreaterThan(0);
      expect(category.vocabulary.length, category.id).toBeGreaterThanOrEqual(2);
      expect(category.cta.length, category.id).toBeGreaterThan(3);
      expect(category.defaultSections[0], category.id).toBe("hero");
      expect(category.defaultSections.at(-1), category.id).toBe("contato");
      expect(["low", "medium", "high"]).toContain(category.risk);
    }
  });

  it("reads the risk from the review level", () => {
    expect(riskOf("padaria")).toBe("low");
    expect(riskOf("chaveiro")).toBe("medium");
    expect(riskOf("dentista")).toBe("high");
    expect(riskOf("outro")).toBe("medium");
  });

  it("never lists a blocked topic in a label, a synonym or the vocabulary", () => {
    for (const category of categories) {
      const words = [category.label, ...category.synonyms, ...category.vocabulary];
      for (const word of words) expect(blockedTopic(word), `${category.id}: ${word}`).toBeNull();
    }
  });

  it("does not take a caregiver for adult content", () => {
    expect(blockedTopic("acompanhante de idosos")).toBeNull();
    expect(blockedTopic("acompanhante hospitalar")).toBeNull();
    expect(blockedTopic("acompanhantes")).toBe("conteúdo adulto");
  });

  it("reads accented words whole, so frames are not weapons", () => {
    expect(blockedTopic("Vendemos armações e lentes")).toBeNull();
    expect(blockedTopic("venda de armas")).toBe("venda de armas e munição");
    expect(blockedTopic("Munição e acessórios")).toBe("venda de armas e munição");
  });

  it("lets a row change the family's button", () => {
    expect(categoryInfo("creche")?.cta).toBe("Agendar visita");
    expect(categoryInfo("padaria")?.cta).toBe(familyInfo.food.defaultCta);
  });
});

describe("reserved subdomains", () => {
  it("refuses imitation words anywhere and reserved names alone", () => {
    expect(isReservedSubdomain("www")).toBe(true);
    expect(isReservedSubdomain("nubank-ofertas")).toBe(true);
    expect(isReservedSubdomain("loja-do-gov")).toBe(true);
    expect(isReservedSubdomain("caixa-de-costura")).toBe(false);
    expect(isReservedSubdomain("padaria-do-ze")).toBe(false);
  });
});
