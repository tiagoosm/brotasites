import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseAnySiteConfig, planPages, siteConfig13Schema } from "../src/v1.3/index.js";

// biome-ignore lint/suspicious/noExplicitAny: examples are edited as loose JSON.
type Json = Record<string, any>;
const read = (name: string): Json =>
  JSON.parse(readFileSync(new URL(`../../../docs/${name}`, import.meta.url), "utf8"));
const example12 = read("site-config.example.json");
const example13 = read("site-config.example.v13.json");
const clone = (): Json => structuredClone(example13);
const page = (config: Json, id: string): Json => config.pages.find((p: Json) => p.id === id);
const paths = (config: Json) => {
  const result = siteConfig13Schema.safeParse(config);
  expect(result.success).toBe(false);
  return result.error?.issues.map((issue) => issue.path.join(".")) ?? [];
};
const modes = (config: Json) =>
  Object.fromEntries(
    planPages(siteConfig13Schema.parse(config)).map((item) => [item.id, item.mode]),
  );

describe("schema 1.3", () => {
  it("accepts the 1.3 example", () => {
    expect(siteConfig13Schema.safeParse(example13).error?.issues).toBeUndefined();
  });

  it("reads 1.2 and 1.3 configs side by side", () => {
    expect(parseAnySiteConfig(example12)).toMatchObject({ success: true, version: "1.2" });
    expect(parseAnySiteConfig(example13)).toMatchObject({ success: true, version: "1.3" });
    expect(parseAnySiteConfig({ ...example12, schemaVersion: "9" }).success).toBe(false);
  });

  // E57 PR 1: where each chosen color is used, recorded only in 1.3.
  it("accepts brand.colorUsage in 1.3 and rejects it in 1.2", () => {
    const usage = {
      colors: [
        { hex: "#6B1E1E", role: "primary", usage: "button" },
        { hex: "#F2C230", role: "support", usage: "decorative" },
      ],
      cvdMerge: false,
    };
    const with13 = clone();
    with13.brand.colorUsage = usage;
    expect(siteConfig13Schema.safeParse(with13).error?.issues).toBeUndefined();
    // E59 PR 2: the direction's rule, absent when the colors are exact.
    with13.brand.colorUsage = { ...usage, rule: "contrast" };
    expect(siteConfig13Schema.safeParse(with13).error?.issues).toBeUndefined();
    with13.brand.colorUsage = { ...usage, rule: "any" };
    expect(paths(with13)).toContain("brand.colorUsage.rule");
    const with12 = structuredClone(example12);
    with12.brand.colorUsage = usage;
    expect(parseAnySiteConfig(with12).success).toBe(false);
    const bad = clone();
    bad.brand.colorUsage = {
      colors: [{ hex: "#6B1E1E", role: "primary", usage: "fundo" }],
      cvdMerge: false,
    };
    expect(paths(bad)).toContain("brand.colorUsage.colors.0.usage");
  });

  it("rejects an unknown page, a repeated page and a long price", () => {
    const unknown = clone();
    unknown.pages.push({ id: "blog", enabled: true, content: {} });
    expect(paths(unknown)).toContain("pages.3.id");
    const repeated = clone();
    repeated.pages.push(structuredClone(page(repeated, "equipe")));
    expect(paths(repeated)).toContain("pages");
    const price = clone();
    page(price, "cardapio").content.items[0].price = "R$ 1,00 ".repeat(5);
    expect(paths(price)).toContain("pages.0.content.items.0.price");
  });

  it("keeps before-and-after out of beauty and health", () => {
    const config = clone();
    config.pages.push({
      id: "antes-depois",
      enabled: true,
      content: { title: "Antes e depois", items: [] },
    });
    config.business.category = "salao-beleza";
    config.business.family = "beauty";
    expect(paths(config)).toContain("pages");
  });

  it("asks for the minimum only on an enabled page", () => {
    const config = clone();
    page(config, "equipe").content.members = [];
    expect(paths(config)).toContain("pages.1.content.members");
    page(config, "equipe").enabled = false;
    expect(siteConfig13Schema.safeParse(config).success).toBe(true);
  });
});

describe("planPages", () => {
  it("plans the example: menu page, team and the rest as anchors", () => {
    expect(modes(example13)).toMatchObject({
      inicio: "page",
      cardapio: "page",
      equipe: "anchor",
      sobre: "anchor",
      servicos: "anchor",
      galeria: "anchor",
      depoimentos: "hidden",
      faq: "anchor",
      contato: "anchor",
    });
  });

  it("turns a kind into a page exactly at its threshold", () => {
    const config = clone();
    page(config, "cardapio").content.items.splice(6);
    expect(modes(config).cardapio).toBe("anchor");
    page(config, "cardapio").content.items.push({ name: "Sonho" });
    expect(modes(config).cardapio).toBe("page");
  });

  it("hides a disabled or empty kind and never makes contact a page", () => {
    const config = clone();
    page(config, "cardapio").enabled = false;
    expect(modes(config).cardapio).toBe("hidden");
    expect(modes(config).contato).toBe("anchor");
  });

  it("gives every planned kind a pt-BR label and lists only enabled kinds", () => {
    const plan = planPages(siteConfig13Schema.parse(example13));
    expect(plan.find((item) => item.id === "cardapio")?.label).toBe("Cardápio");
    expect(plan.some((item) => item.id === "marcas")).toBe(false);
  });

  it("makes the about page from a long history", () => {
    const config = clone();
    page(config, "sobre").content.history = "Uma história longa. ".repeat(30);
    expect(modes(config).sobre).toBe("page");
  });

  it("hides the about page when the client switched its section off, extras or not", () => {
    const config = clone();
    page(config, "sobre").content.history = "Uma história longa. ".repeat(30);
    config.sections.find((s: Json) => s.id === "sobre").enabled = false;
    expect(modes(config).sobre).toBe("hidden");
  });
});

describe("recommended pages", () => {
  it("names only known page kinds, with contact in every family", async () => {
    const { familyInfo, families, pageIds } = await import("../src/v1.3/index.js");
    for (const family of families) {
      const pages = familyInfo[family].recommendedPages;
      expect(pages.every((id) => (pageIds as readonly string[]).includes(id))).toBe(true);
      expect(pages).toContain("contato");
    }
  });
});
