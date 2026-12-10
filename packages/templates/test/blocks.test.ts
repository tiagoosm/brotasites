import { readFileSync } from "node:fs";
import { variants } from "@brotasites/catalog";
import { compositionSchema } from "@brotasites/schema/blocks";
import { parseSiteConfig, type Section } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import { blockRecipes, recipeFor } from "../src/blocks/recipes";

const example = (() => {
  const raw = JSON.parse(
    readFileSync(new URL("../../../docs/site-config.example.json", import.meta.url), "utf8"),
  );
  const result = parseSiteConfig(raw);
  if (!result.success) throw new Error("The 1.2 example is invalid");
  return result.data;
})();

const everyAsset = { hasAsset: () => true };
const noAsset = { hasAsset: () => false };
const section = <Id extends Section["id"]>(id: Id) => {
  const found = example.sections.find((s) => s.id === id);
  if (!found) throw new Error(`no ${id} in the example`);
  return structuredClone(found) as Extract<Section, { id: Id }>;
};

const blockSections = [
  "sobre",
  "servicos",
  "como-funciona",
  "diferenciais",
  "galeria",
  "depoimentos",
  "faq",
  "cta-final",
] as const;

describe("block recipes (the safety composition)", () => {
  it("covers every variant in the catalog, with the 8 base variants drawn by blocks", () => {
    expect(Object.keys(blockRecipes).sort()).toEqual(variants.map((v) => v.id).sort());
    const byBlocks = Object.entries(blockRecipes)
      .filter(([, kind]) => kind === "blocks")
      .map(([id]) => id)
      .sort();
    expect(byBlocks).toEqual(
      [
        "sobre-split",
        "servicos-cards",
        "como-funciona-steps",
        "diferenciais-grid",
        "galeria-mosaic",
        "depoimentos-cards",
        "faq-accordion",
        "cta-final-band",
      ].sort(),
    );
  });

  it.each(blockSections)("builds a valid tree for %s", (id) => {
    const found = example.sections.find((s) => s.id === id);
    if (!found) return;
    const recipe = recipeFor(found, everyAsset);
    expect(recipe).not.toBeNull();
    // An empty section (no testimonials yet) draws its heading alone; any tree it has must parse.
    if (recipe?.composition.blocks.length) {
      const parsed = compositionSchema.safeParse(recipe.composition);
      expect(parsed.error?.issues).toBeUndefined();
    }
    expect(recipe?.frame.title).toBe((found.content as { title: string }).title);
  });

  it("returns nothing for hero and contato, which stay components", () => {
    expect(recipeFor(section("hero"), everyAsset)).toBeNull();
    expect(recipeFor(section("contato"), everyAsset)).toBeNull();
  });

  it("drops a gallery whose photos are all missing", () => {
    expect(recipeFor(section("galeria"), noAsset)).toBeNull();
  });

  it("keeps only the photos that exist", () => {
    const galeria = section("galeria");
    const kept = galeria.content.images[0]?.assetId;
    const recipe = recipeFor(galeria, { hasAsset: (id) => id === kept });
    const gallery = recipe?.composition.blocks.find((b) => b.type === "galeria");
    expect(gallery?.type === "galeria" && gallery.images.map((i) => i.assetId)).toEqual([kept]);
  });

  it("puts the about text alone with an ornament when the photo is missing", () => {
    const recipe = recipeFor(section("sobre"), noAsset);
    expect(recipe?.composition.blocks.map((b) => b.type)).toEqual(["texto"]);
    expect(recipe?.frame.ornament).toBe(true);
  });

  it("renders an empty about as a heading only, never an invalid tree", () => {
    const sobre = section("sobre");
    sobre.content.text = "";
    sobre.content.image = null;
    const recipe = recipeFor(sobre, everyAsset);
    expect(recipe?.composition.blocks).toEqual([]);
  });

  it("shows the testimonials it is given and nothing more", () => {
    const depoimentos = section("depoimentos");
    depoimentos.content.items = [
      { name: "Ana", text: "Pão sempre quente.", authorized: true },
      { name: "Rui", context: "Vizinho", text: "Atendimento gentil.", authorized: true },
    ];
    const recipe = recipeFor(depoimentos, everyAsset);
    const quotes = JSON.stringify(recipe?.composition).match(/"type":"citacao"/g) ?? [];
    expect(quotes).toHaveLength(depoimentos.content.items.length);
  });

  it("copies prices only from the content", () => {
    const servicos = section("servicos");
    servicos.content.items = [{ name: "Pão", price: "R$ 1,00" }, { name: "Bolo" }];
    const cards = recipeFor(servicos, everyAsset)?.composition.blocks[0];
    expect(cards?.type === "cartoes" && cards.items.map((i) => i.price)).toEqual([
      "R$ 1,00",
      undefined,
    ]);
  });

  it("turns the final call's button into a call block with the client's action", () => {
    const cta = section("cta-final");
    const call = recipeFor(cta, everyAsset)?.composition.blocks.find((b) => b.type === "chamada");
    expect(call).toMatchObject({ type: "chamada", label: cta.content.cta.label });
    expect(call && "title" in call ? call.title : undefined).toBeUndefined();
  });
});
