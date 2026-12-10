import { readFileSync } from "node:fs";
import { compositionSchema } from "@brotasites/schema/blocks";
import { ownPageIds, type Page, siteConfig13Schema } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import { pageRecipe } from "../src/blocks/page-recipes";
import { orderLink } from "../src/v12/lib/links";

const example = siteConfig13Schema.parse(
  JSON.parse(
    readFileSync(new URL("../../../docs/site-config.example.v13.json", import.meta.url), "utf8"),
  ),
);
const everyAsset = { hasAsset: () => true };
const noAsset = { hasAsset: () => false };
const image = { assetId: "1e4b7c2d-8a3f-4c6e-9b1d-5f2a8e7c3d10", alt: "Foto" };

/** One filled page of each own kind, for the composition tests. */
const samples: Page[] = [
  {
    id: "sobre",
    enabled: true,
    content: {
      history: "Uma história.",
      values: ["Capricho"],
      numbers: [{ value: "25", label: "anos" }],
    },
  },
  ...(["produtos", "cardapio", "precos", "pacotes", "promocoes"] as const).map((id) => ({
    id,
    enabled: true,
    content: {
      title: "Itens",
      items: Array.from({ length: 30 }, (_, i) => ({
        name: `Item ${i}`,
        price: "R$ 10,00",
        category: i % 2 ? "Doces" : "Salgados",
        image: i < 3 ? image : undefined,
      })),
    },
  })),
  {
    id: "portfolio",
    enabled: true,
    content: { title: "Trabalhos", items: [1, 2, 3].map((n) => ({ title: `Obra ${n}`, image })) },
  },
  {
    id: "equipe",
    enabled: true,
    content: { title: "Equipe", members: [{ name: "Ana", role: "Dona", image }] },
  },
  {
    id: "cursos-turmas",
    enabled: true,
    content: { title: "Cursos", items: [{ name: "Inglês", schedule: "Seg e qua, 19h" }] },
  },
  {
    id: "antes-depois",
    enabled: true,
    content: {
      title: "Antes e depois",
      items: [{ before: image, after: image, caption: "Pintura" }],
    },
  },
  { id: "areas-atendidas", enabled: true, content: { title: "Onde atendemos" } },
  {
    id: "marcas",
    enabled: true,
    content: { title: "Marcas", items: [{ name: "A" }, { name: "B" }, { name: "C" }] },
  },
] as Page[];

const config = {
  ...example,
  business: { ...example.business, serviceArea: ["Centro", "Vila Nova"] },
};

describe("orderLink", () => {
  it("opens WhatsApp with the item's name in the message", () => {
    expect(orderLink(example.business, "Pão de queijo")).toBe(
      "https://wa.me/5535999990000?text=Ol%C3%A1!%20Quero%20pedir%3A%20P%C3%A3o%20de%20queijo",
    );
  });
  it("has no link without WhatsApp", () => {
    const business = { ...example.business, contact: { phone: "3535550000" } };
    expect(orderLink(business, "Pão")).toBeNull();
  });
});

describe("page recipes", () => {
  it("covers every own page kind with a valid composition", () => {
    expect(samples.map((page) => page.id).sort()).toEqual([...ownPageIds].sort());
    for (const page of samples) {
      const recipe = pageRecipe(page, config, everyAsset);
      expect(recipe, page.id).not.toBeNull();
      const parsed = compositionSchema.safeParse(recipe?.composition);
      expect(parsed.error?.issues, page.id).toBeUndefined();
    }
  });

  it("groups a catalog by category with an order button on every item", () => {
    const recipe = pageRecipe(samples[1] as Page, config, everyAsset);
    const titles = recipe?.composition.blocks.filter((block) => block.type === "titulo");
    expect(titles?.map((block) => block.type === "titulo" && block.text)).toEqual([
      "Salgados",
      "Doces",
    ]);
    const json = JSON.stringify(recipe);
    expect(json.match(/"order":true/g)?.length).toBe(30);
    expect(json).not.toMatch(/https?:/);
  });

  it("lists a menu without photos as a price table", () => {
    const menu = structuredClone(samples[2]) as Page;
    if (menu.id === "cardapio") for (const item of menu.content.items) item.image = undefined;
    const types = pageRecipe(menu, config, everyAsset)?.composition.blocks.map((b) => b.type);
    expect(types).toContain("tabela-precos");
    expect(types).not.toContain("cartoes");
  });

  it("drops missing photos and pairs that lost one", () => {
    const portfolio = pageRecipe(samples[6] as Page, config, noAsset);
    expect(portfolio).toBeNull();
    const pairs = pageRecipe(samples[9] as Page, config, noAsset);
    expect(pairs).toBeNull();
    const team = pageRecipe(samples[7] as Page, config, noAsset);
    expect(JSON.stringify(team)).not.toContain("assetId");
  });

  it("returns null for a disabled page", () => {
    expect(pageRecipe({ ...(samples[7] as Page), enabled: false }, config, everyAsset)).toBeNull();
  });

  it("lists the service area on its page", () => {
    const recipe = pageRecipe(samples[10] as Page, config, everyAsset);
    expect(JSON.stringify(recipe)).toContain("Vila Nova");
  });
});
