import { variants } from "@brotasites/catalog";
import { categories, familyInfo } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import { drawDirections, type EngineInput, suitsTrade } from "../src/index.js";

// E63: what the first section under the hero is about, and button colors that suit the trade.

const rounds = (id: string, extra: Partial<EngineInput> = {}) => {
  const category = categories.find((item) => item.id === id);
  if (!category) throw new Error(id);
  return Array.from({ length: 25 }, (_, i) =>
    drawDirections(
      {
        name: `Negócio ${i}`,
        city: "Campinas",
        category: category.id,
        family: category.family,
        feelings: [],
        brandColors: [],
        hasLogo: false,
        photos: "good",
        round: 0,
        ...extra,
      },
      variants,
    ),
  );
};

const usual = (family: keyof typeof familyInfo) =>
  familyInfo[family].defaultSections.filter((id) => !["hero", "contato"].includes(id));

describe("the subject under the hero", () => {
  it("differs between the directions while the site has another subject to lead with", () => {
    for (const [id, family, different] of [
      ["salao-beleza", "beauty", 3],
      ["padaria", "food", 2],
      ["eletricista", "home-services", 2],
    ] as const) {
      for (const { directions } of rounds(id)) {
        const leads = directions.map(
          ({ identity }) => identity.tuning?.sectionOrder?.[0] ?? usual(family)[0],
        );
        expect(new Set(leads).size, id).toBeGreaterThanOrEqual(different);
      }
    }
  });

  it("never leads with a gallery when the client has no photos", () => {
    for (const { directions } of rounds("salao-beleza", { photos: "none" })) {
      const moved = directions.filter((d) => d.identity.tuning?.sectionOrder?.[0] === "galeria");
      expect(moved).toEqual([]);
    }
  });
});

describe("a subject without content", () => {
  it("never leads: the page skips it and two directions would open alike", () => {
    const drawnSections = ["servicos", "sobre"] as const;
    for (const { directions } of rounds("salao-beleza", { drawnSections })) {
      const leads = directions.map(({ identity }) => identity.tuning?.sectionOrder?.[0]);
      expect(leads).not.toContain("galeria");
      expect(new Set(leads.map((lead) => lead ?? "servicos")).size).toBe(2);
    }
  });
});

describe("colors that suit the trade", () => {
  it("keeps pink buttons off an electrician's first two directions", () => {
    for (const { directions, warnings } of rounds("eletricista")) {
      for (const { identity } of directions.slice(0, 2)) {
        expect(suitsTrade(identity.palette, "home-services"), identity.palette.primary).toBe(true);
      }
      expect(warnings).toEqual([]);
    }
  });

  it("leaves a pink logo alone, and calls no color wrong where the trade has no habit", () => {
    const [round] = rounds("eletricista", { hasLogo: true, extractedBrandColors: ["#C2255C"] });
    expect(round?.directions[0]?.identity.palette.primary).toBe("#C2255C");
    const pink = { primary: "#C2255C" } as Parameters<typeof suitsTrade>[0];
    expect(suitsTrade(pink, "home-services")).toBe(false);
    expect(suitsTrade(pink, "beauty")).toBe(true);
  });
});
