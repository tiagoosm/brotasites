import { readFileSync } from "node:fs";
import { variants } from "@brotasites/catalog";
import { compositionSchema } from "@brotasites/schema/blocks";
import { parseSiteConfig, type Section } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import { blockRecipes, layoutRecipe, recipeFor } from "../src/blocks/recipes";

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
const chats = { ...noAsset, whatsapp: true };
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

  // E64: a trade that sells only services may list up to 60; a block holds 12 cards or 24 rows.
  it("draws a long list of services whole, in every arrangement", () => {
    const services = section("servicos");
    services.content.items = Array.from({ length: 57 }, (_, i) => ({
      ...(services.content.items[0] as (typeof services.content.items)[number]),
      name: `Serviço ${i + 1}`,
      price: "A partir de R$ 999.999,99/unidade",
      image: undefined,
    }));
    const recipes = [
      recipeFor(services, noAsset),
      ...["cartoes", "tabela", "quadro-topo", "quadro-lado", "quadro-dupla", "lista"].map(
        (arrangement) =>
          layoutRecipe(services, { arrangement, columns: 3, look: "card" } as never, chats),
      ),
    ];
    for (const recipe of recipes) {
      const parsed = compositionSchema.safeParse(recipe?.composition);
      expect(parsed.error?.issues).toBeUndefined();
      const text = JSON.stringify(recipe?.composition);
      for (const item of services.content.items) expect(text).toContain(`"${item.name}"`);
    }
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

  it("frames every service once one has a photo, in any arrangement (E59)", () => {
    const servicos = section("servicos");
    const image = { assetId: "1e4b7c2d-8a3f-4c6e-9b1d-5f2a8e7c3d10", alt: "Pão" };
    servicos.content.items = [{ name: "Pão", price: "R$ 1,00", image }, { name: "Bolo" }];
    const recipes = [
      recipeFor(servicos, everyAsset),
      ...(["cartoes", "tabela", "lista"] as const).map((arrangement) =>
        layoutRecipe(servicos, { arrangement, columns: 2, look: "plain" }, everyAsset),
      ),
    ];
    for (const recipe of recipes) {
      expect(compositionSchema.safeParse(recipe?.composition).success).toBe(true);
      expect(recipe?.composition.blocks[0]).toMatchObject({
        type: "cartoes",
        framed: true,
        items: [{ image }, { title: "Bolo" }],
      });
    }
    // A file that did not pass the pipeline counts as no photo.
    const plain = recipeFor(servicos, noAsset);
    expect(JSON.stringify(plain)).not.toMatch(/framed|assetId/);
  });

  it("turns the final call's button into a call block with the client's action", () => {
    const cta = section("cta-final");
    const call = recipeFor(cta, everyAsset)?.composition.blocks.find((b) => b.type === "chamada");
    expect(call).toMatchObject({ type: "chamada", label: cta.content.cta.label });
    expect(call && "title" in call ? call.title : undefined).toBeUndefined();
  });
});

describe("layouts chosen by the art director (E56 PR 6b)", () => {
  const tree = (recipe: ReturnType<typeof layoutRecipe>) => {
    const composition = recipe?.composition;
    expect(compositionSchema.safeParse(composition).success).toBe(true);
    return composition?.blocks ?? [];
  };

  it("draws services as a price table with the form's prices only", () => {
    const services = section("servicos");
    const [table] = tree(
      layoutRecipe(services, { arrangement: "tabela", columns: 1, look: "plain" }, everyAsset),
    );
    expect(table?.type).toBe("tabela-precos");
    const rows = (table as { items: { name: string; price?: string }[] }).items;
    expect(rows.map((row) => row.name)).toEqual(services.content.items.map((item) => item.name));
    expect(rows.map((row) => row.price)).toEqual(
      services.content.items.map((item) => item.price || undefined),
    );
  });

  const three = () => {
    const services = section("servicos");
    const [first] = services.content.items;
    if (!first) throw new Error("no services in the example");
    services.content.items = ["Pão", "Bolo", "Café"].map((name) => ({ ...first, name }));
    for (const item of services.content.items) delete item.image;
    return services;
  };

  it("opens services as doors: equal, one large, or bands, solid or outlined (E63)", () => {
    const door = (
      arrangement: "portas" | "porta-grande" | "portas-faixas",
      look: "card" | "plain",
    ) => tree(layoutRecipe(three(), { arrangement, columns: 1, look }, chats))[0];
    // One column is what the bands are: equal doors and a large one keep at least two.
    expect(door("portas", "card")).toMatchObject({ type: "cartoes", columns: 2, door: "solid" });
    expect(door("portas", "card")).not.toHaveProperty("lead");
    expect(door("porta-grande", "plain")).toMatchObject({
      columns: 2,
      door: "outline",
      lead: true,
    });
    expect(door("portas-faixas", "card")).toMatchObject({ columns: 1, door: "solid" });
  });

  it("keeps plain cards without WhatsApp: a door that leads nowhere is not drawn (E63)", () => {
    const [block] = tree(
      layoutRecipe(three(), { arrangement: "portas", columns: 3, look: "card" }, noAsset),
    );
    expect(block).not.toHaveProperty("door");
  });

  it("sets the client's first services in large type on a board, in the client's order (E63)", () => {
    const board = (arrangement: "quadro-lado" | "quadro-topo" | "quadro-dupla") =>
      tree(layoutRecipe(three(), { arrangement, columns: 2, look: "card" }, noAsset))[0];
    expect(board("quadro-lado")).toMatchObject({ type: "tabela-precos", board: "side", lead: 1 });
    expect(board("quadro-topo")).toMatchObject({ board: "top", lead: 1, columns: 2 });
    expect(board("quadro-dupla")).toMatchObject({ board: "top", lead: 2 });
    const names = (board("quadro-topo") as { items: { name: string }[] }).items.map((i) => i.name);
    expect(names).toEqual(["Pão", "Bolo", "Café"]);
  });

  it("keeps plain cards when doors or a board do not suit the items (E63)", () => {
    const services = three();
    const many = structuredClone(services);
    many.content.items = Array.from({ length: 7 }, (_, i) => ({
      ...(services.content.items[0] as (typeof services.content.items)[number]),
      name: `Item ${i}`,
    }));
    const few = structuredClone(services);
    few.content.items.length = 2;
    const cases = [
      [many, "portas"],
      [few, "quadro-lado"],
    ] as const;
    for (const [data, arrangement] of cases) {
      const [block] = tree(layoutRecipe(data, { arrangement, columns: 2, look: "card" }, chats));
      expect(block?.type).toBe("cartoes");
      expect(block).not.toHaveProperty("door");
    }
    // Photos the client sent are never dropped for a layout without room for them.
    const image = { assetId: "1e4b7c2d-8a3f-4c6e-9b1d-5f2a8e7c3d10", alt: "Pão" };
    const photos = three();
    Object.assign(photos.content.items[0] as object, { image });
    const [cards] = tree(
      layoutRecipe(
        photos,
        { arrangement: "porta-grande", columns: 2, look: "card" },
        { ...everyAsset, whatsapp: true },
      ),
    );
    expect(cards).toMatchObject({ framed: true });
  });

  it("clamps the columns to the number of items", () => {
    const services = section("servicos");
    services.content.items = services.content.items.slice(0, 2);
    const [cards] = tree(
      layoutRecipe(services, { arrangement: "cartoes", columns: 4, look: "card" }, everyAsset),
    );
    expect((cards as { columns: number }).columns).toBe(2);
  });

  it("turns steps into a numbered list and differentials into a checked one", () => {
    const howItWorks = {
      id: "como-funciona",
      enabled: true,
      content: {
        title: "Como funciona",
        steps: [
          { title: "Escolha", text: "" },
          { title: "Encomende", text: "" },
        ],
      },
    } as unknown as Section;
    const differentials = {
      id: "diferenciais",
      enabled: true,
      content: {
        title: "Por que nós",
        items: [{ title: "Fermentação natural", text: "", icon: "star" }],
      },
    } as unknown as Section;
    const [steps] = tree(
      layoutRecipe(howItWorks, { arrangement: "lista", columns: 1, look: "plain" }, everyAsset),
    );
    expect(steps).toMatchObject({ type: "lista", marker: "number" });
    const [diff] = tree(
      layoutRecipe(differentials, { arrangement: "lista", columns: 1, look: "plain" }, everyAsset),
    );
    expect(diff).toMatchObject({ type: "lista", marker: "check" });
  });

  it("puts the about photo first when inverted, and stacks it when asked", () => {
    const about = section("sobre");
    const [inverted] = tree(
      layoutRecipe(
        about,
        { arrangement: "split-invertido", columns: 2, look: "plain" },
        everyAsset,
      ),
    );
    expect((inverted as { children: { type: string }[] }).children[0]?.type).toBe("imagem");
    const stacked = tree(
      layoutRecipe(about, { arrangement: "empilhado", columns: 1, look: "plain" }, everyAsset),
    );
    expect(stacked.map((block) => block.type)).toEqual(["texto", "imagem"]);
  });

  it("draws the gallery as a grid and keeps testimonials as given", () => {
    const [gallery] = tree(
      layoutRecipe(
        section("galeria"),
        { arrangement: "grade", columns: 3, look: "plain" },
        everyAsset,
      ),
    );
    expect(gallery).toMatchObject({ type: "galeria", layout: "grid" });
    const quotes = section("depoimentos");
    quotes.content.items = [
      { name: "Ana", text: "O pão de sábado é o melhor do bairro.", context: "", authorized: true },
    ] as typeof quotes.content.items;
    const [grid] = tree(
      layoutRecipe(quotes, { arrangement: "cartoes", columns: 1, look: "plain" }, everyAsset),
    );
    const children = (grid as { children: { text: string }[] }).children;
    expect(children.map((child) => child.text)).toEqual(
      quotes.content.items.map((item) => item.text),
    );
  });

  it("falls back to the section's own recipe for an arrangement it does not have", () => {
    const faq = section("faq");
    expect(
      layoutRecipe(faq, { arrangement: "lista", columns: 1, look: "plain" }, everyAsset),
    ).toEqual(recipeFor(faq, everyAsset));
  });
});
