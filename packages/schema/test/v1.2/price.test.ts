import { describe, expect, it } from "vitest";
import {
  allowsPrices,
  categoryIds,
  contentAnswersSchema,
  type FormDraft,
  formatCost,
  formPageIds,
  formToSiteConfig,
  pageChoicesFor,
  pagesOf,
  priceDigits,
  pricesMissing,
  readDraft,
  sectionsOf,
} from "../../src/v1.2/index.js";
import { formToSiteConfig13, siteConfig13Schema } from "../../src/v1.3/index.js";

// E64 stage 3: structured prices, "Preços" as "Produtos", old drafts untouched.

const draft = (category: string, over: Partial<FormDraft> = {}): FormDraft => ({
  business: { name: "Casa Lima", category, city: "Lavras", state: "MG" },
  contact: { whatsapp: "5535999990000", hasFixedAddress: false, serviceArea: ["Centro"] },
  ...over,
});

describe("the price of an item", () => {
  it("reads as Brazilians write it", () => {
    expect(formatCost({ kind: "valor", cents: 1290 })).toBe("R$\u00a012,90");
    expect(formatCost({ kind: "valor", cents: 5 })).toBe("R$\u00a00,05");
    expect(formatCost({ kind: "valor", cents: 123456, from: true })).toBe(
      "A partir de R$\u00a01.234,56",
    );
    expect(formatCost({ kind: "valor", cents: 3990, unit: "kg" })).toBe("R$\u00a039,90/kg");
    expect(formatCost({ kind: "consulta" })).toBe("Sob consulta");
    const longest = { kind: "valor", cents: 99_999_999, from: true, unit: "unidade" } as const;
    expect(formatCost(longest).length).toBeLessThanOrEqual(40);
  });

  it("takes only the digits the client types, as cents", () => {
    expect(priceDigits("1290")).toBe(1290);
    expect(priceDigits("R$ 12,90")).toBe(1290);
    expect(priceDigits("R$ 0,0")).toBe(0);
    expect(priceDigits("")).toBe(0);
    // Past the largest price, the extra digit is not taken.
    expect(priceDigits("123456789012")).toBe(12_345_678);
  });

  it("goes to the site in place of the old text, which stays in the draft", () => {
    const services = [
      { name: "Corte", price: "uns 40", cost: { kind: "valor" as const, cents: 4500 } },
      { name: "Barba", price: "R$ 25" },
      { name: "Luzes", price: "depende", cost: null },
    ];
    const config = formToSiteConfig(draft("barbearia", { content: { services } }));
    const section = config.sections.find((item) => item.id === "servicos");
    const { items } = (section as { content: unknown }).content as { items: { price?: string }[] };
    expect(items.map((item) => item.price)).toEqual(["R$\u00a045,00", "R$ 25", "depende"]);
  });
});

describe("a price is asked of what the client writes now", () => {
  const services = (rows: object[]) =>
    draft("eletricista", { content: { services: rows } as never });

  it("never of an item from before", () => {
    expect(
      pricesMissing(services([{ name: "Tomada" }, { name: "Chuveiro", price: "R$ 80" }])),
    ).toEqual([]);
  });

  it("of a new or changed one, by name", () => {
    expect(pricesMissing(services([{ name: "Tomada", cost: null }]))).toEqual(["Tomada"]);
    expect(
      pricesMissing(services([{ name: "Tomada", cost: { kind: "valor", cents: 0 } }])),
    ).toEqual(["Tomada"]);
    expect(pricesMissing(services([{ name: "Tomada", cost: { kind: "consulta" } }]))).toEqual([]);
    expect(
      pricesMissing(services([{ name: "Tomada", cost: { kind: "valor", cents: 100 } }])),
    ).toEqual([]);
    // A blank row is no item.
    expect(pricesMissing(services([{ name: " ", cost: null }]))).toEqual([]);
  });

  it("only in the parts of the site that are on", () => {
    const cost = null;
    const content = {
      services: [{ name: "A", cost }],
      catalog: { pacotes: [{ name: "B", cost }], promocoes: [{ name: "C", cost }] },
      courses: [{ name: "D", cost }],
    };
    expect(
      pricesMissing(draft("eletricista", { sections: ["sobre"], pages: ["pacotes"], content })),
    ).toEqual(["B"]);
  });

  it("the answers' schema takes the cost and refuses a made-up one", () => {
    const base = { highlights: [], faq: [], testimonials: [], photos: [] };
    const passes = (cost: unknown) =>
      contentAnswersSchema.safeParse({ ...base, services: [{ name: "A", cost }] }).success;
    expect(passes(null)).toBe(true);
    expect(passes({ kind: "valor", cents: 1290, from: true, unit: "hora" })).toBe(true);
    expect(passes({ kind: "valor", cents: -1 })).toBe(false);
    expect(passes({ kind: "valor", cents: 12.5 })).toBe(false);
    expect(passes({ kind: "valor", cents: 1, unit: "arroba" })).toBe(false);
  });
});

describe("health and law show no prices", () => {
  it("in the trades the page matrix kept without a price list", () => {
    for (const id of ["dentista", "psicologia", "clinica-medica", "advogado", "advocacia-familia"])
      expect(allowsPrices(id), id).toBe(false);
    for (const id of [
      "veterinario",
      "pilates-personal",
      "terapias-integrativas",
      "padaria",
      "contador",
    ])
      expect(allowsPrices(id), id).toBe(true);
    expect(allowsPrices(undefined)).toBe(true);
  });

  it("nothing is asked and nothing goes to the site, services included", () => {
    const content = { services: [{ name: "Limpeza", price: "R$ 200", cost: null }] };
    const dentist = draft("dentista", { content });
    expect(pricesMissing(dentist)).toEqual([]);
    expect(JSON.stringify(formToSiteConfig13(dentist))).not.toContain("R$ 200");
    expect(content.services[0]?.price).toBe("R$ 200");
  });
});

describe("Preços is Produtos", () => {
  const sola = { name: "Troca de sola", price: "R$ 60" };
  const graxa = { name: "Graxa", price: "R$ 15" };

  it("no trade is offered Preços", () => {
    expect(formPageIds).not.toContain("precos");
    for (const id of categoryIds) {
      const { recommended, more } = pageChoicesFor(id);
      expect([...recommended, ...more] as string[], id).not.toContain("precos");
    }
  });

  it("where the trade sells products, the items join Produtos and the page stays on", () => {
    const read = readDraft(
      draft("pet-shop", {
        pages: ["precos", "marcas"] as never,
        content: { catalog: { precos: [sola, graxa] } },
      }),
    );
    expect(read.content?.catalog?.produtos).toEqual([sola, graxa]);
    expect(read.content?.catalog?.precos).toBeUndefined();
    expect(pagesOf(read)).toEqual(["produtos", "marcas"]);
  });

  it("where it sells only services, they join Serviços, every one of them", () => {
    const nine = Array.from({ length: 9 }, (_, i) => ({ name: `Serviço ${i}` }));
    const prices = Array.from({ length: 48 }, (_, i) => ({ name: `Item ${i}`, price: "R$ 10" }));
    const read = readDraft(
      draft("adestrador-passeador", {
        sections: ["servicos", "sobre"],
        pages: ["precos"] as never,
        content: { services: nine, catalog: { precos: prices } },
      }),
    );
    expect(read.content?.services).toHaveLength(57);
    expect(pagesOf(read)).toEqual([]);
    const config = siteConfig13Schema.parse(formToSiteConfig13(read));
    const services = config.sections.find((item) => item.id === "servicos");
    expect(services?.id === "servicos" && services.content.items).toHaveLength(57);
    expect(config.pages.map((page) => page.id)).not.toContain("precos");
  });

  it("turns Serviços on when the prices were on without it", () => {
    const read = readDraft(
      draft("contador", {
        sections: ["sobre"],
        pages: ["precos"] as never,
        content: { catalog: { precos: [sola] } },
      }),
    );
    expect(sectionsOf(read)).toContain("servicos");
    expect(read.content?.services).toEqual([sola]);
  });

  it("joins the same item once and never drops a different one", () => {
    const catalog = {
      produtos: [
        { name: "Graxa", description: "Preta" },
        { name: "Sola", price: "R$ 50" },
      ],
      precos: [graxa, { name: "sola ", price: "R$ 60" }, sola],
    };
    const read = readDraft(
      draft("pet-shop", { pages: ["produtos", "precos"] as never, content: { catalog } }),
    );
    expect(read.content?.catalog?.produtos).toEqual([
      { name: "Graxa", description: "Preta", price: "R$ 15" },
      { name: "Sola", price: "R$ 50" },
      { name: "sola ", price: "R$ 60" },
      sola,
    ]);
    expect(pagesOf(read)).toEqual(["produtos"]);
  });

  it("never shows what the client had turned off, and keeps it", () => {
    const catalog = { produtos: [graxa], precos: [sola] };
    const off = readDraft(draft("pet-shop", { pages: ["produtos"], content: { catalog } }));
    expect(off.content?.catalog).toEqual(catalog);
    const swapped = readDraft(
      draft("pet-shop", { pages: ["precos"] as never, content: { catalog } }),
    );
    expect(swapped.content?.catalog).toEqual({ produtos: [sola], precos: [graxa] });
    expect(pagesOf(swapped)).toEqual(["produtos"]);
    // Reading twice changes nothing more.
    expect(readDraft(swapped)).toBe(swapped);
    expect(readDraft(off)).toBe(off);
  });

  it("a draft from before pages could be chosen keeps its price list on", () => {
    const read = readDraft(draft("salao-beleza", { content: { catalog: { precos: [sola] } } }));
    expect(pagesOf(read)).toContain("produtos");
    expect(read.content?.catalog?.produtos).toEqual([sola]);
  });

  it("leaves a draft without prices, or without a trade yet, as it is", () => {
    const plain = draft("padaria", { content: { catalog: { cardapio: [sola] } } });
    expect(readDraft(plain)).toBe(plain);
    const unsure: FormDraft = { content: { catalog: { precos: [sola] } } };
    expect(readDraft(unsure)).toBe(unsure);
  });
});
