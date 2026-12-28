import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  contentAnswersSchema,
  type FormDraft,
  formPageIds,
  formToSiteConfig13,
  missingToGenerate,
  ownPageIds,
  pagesOf,
  pageTips,
  planPages,
  safeParseAnySiteConfig,
  sectionsOf,
  siteConfig13Schema,
} from "../../src/v1.3/index.js";
import { example } from "../v1.2/helpers.js";

const photo = (n: number, extra: object = {}) => ({
  assetId: `0b6f2a4e-5c1d-4e8a-9f3b-2d7c6a1e4${String(n).padStart(3, "0")}`,
  alt: `Foto ${n}`,
  ...extra,
});

const base = (category: string, extra: Partial<FormDraft> = {}): FormDraft => ({
  business: {
    name: "Negócio Teste",
    category,
    city: "Santa Rita do Sapucaí",
    state: "MG",
    description: "Um negócio de bairro que atende bem quem chega, há muitos anos.",
  },
  brand: { logoAsset: null, brandColors: [], feelings: [] },
  contact: {
    whatsapp: "5535999990000",
    hasFixedAddress: true,
    street: "Rua das Flores",
    serviceArea: [],
    openingHours: { mode: "byAppointment", rules: [] },
  },
  ...extra,
});

const parse = (draft: FormDraft) => {
  const parsed = siteConfig13Schema.safeParse(formToSiteConfig13(draft));
  expect(parsed.success, parsed.error?.message).toBe(true);
  return parsed.data as NonNullable<typeof parsed.data>;
};

describe("pages in the form (E56 PR 5b)", () => {
  it("lists the own page kinds the form can turn on (E64: Preços is Produtos)", () => {
    expect([...formPageIds].sort()).toEqual(
      ownPageIds.filter((id) => id !== "sobre" && id !== "precos").sort(),
    );
  });

  it("turns the family's recommended pages on until the client chooses", () => {
    expect(pagesOf(base("padaria"))).toEqual(["cardapio"]);
    expect(pagesOf(base("eletricista"))).toEqual(["areas-atendidas", "antes-depois"]);
    // The family's section pages come on too; a food site leads with its menu, not services.
    expect(sectionsOf(base("padaria"))).toEqual(["galeria", "contato", "sobre", "cta-final"]);
    expect(pagesOf({ ...base("padaria"), pages: ["equipe", "nada" as never] })).toEqual(["equipe"]);
    // Before and after only in its families, even if a stored draft asks for it.
    expect(pagesOf({ ...base("padaria"), pages: ["antes-depois"] })).toEqual([]);
  });

  it("keeps services on for an old draft that already has them", () => {
    const draft = base("padaria", {
      content: { services: [{ name: "Pão francês" }] },
    });
    expect(sectionsOf(draft)).toContain("servicos");
  });

  it("builds a 1.3 config whose pages carry the client's own items", () => {
    const draft = base("padaria", {
      content: {
        catalog: {
          cardapio: [
            { name: "Pão de queijo", price: "R$ 2,50", category: "Salgados" },
            { name: " ", price: "R$ 1" },
            { name: "Bolo de fubá", description: "Receita da avó" },
          ],
        },
      },
    });
    const config = parse(draft);
    expect(config.schemaVersion).toBe("1.3");
    const menu = config.pages.find((page) => page.id === "cardapio");
    expect(menu?.enabled).toBe(true);
    expect(menu?.id === "cardapio" && menu.content.items.map((item) => item.name)).toEqual([
      "Pão de queijo",
      "Bolo de fubá",
    ]);
    expect(menu?.id === "cardapio" && menu.content.items[0]?.price).toBe("R$ 2,50");
    expect(planPages(config).find((item) => item.id === "cardapio")?.mode).toBe("anchor");
    // A menu is enough to send: the client does not need a service as well.
    expect(
      missingToGenerate({ ...draft, business: { ...draft.business, description: "" } }),
    ).toEqual([]);
  });

  it("keeps a page under its minimum off, so the config still parses", () => {
    const config = parse(
      base("roupas", {
        pages: ["marcas", "equipe"],
        content: { brands: ["Marca A", "Marca B"], team: [{ name: "" }] },
      }),
    );
    expect(config.pages.find((page) => page.id === "marcas")?.enabled).toBe(false);
    expect(config.pages.find((page) => page.id === "equipe")?.enabled).toBe(false);
  });

  it("takes portfolio and before-and-after photos out of the gallery", () => {
    const draft = base("eletricista", {
      sections: ["galeria", "contato"],
      pages: ["antes-depois", "portfolio"],
      content: {
        photos: [
          photo(1, { use: "hero" }),
          photo(2, { use: "antes" }),
          photo(3, { use: "depois" }),
          photo(4, { use: "portfolio", alt: "Quadro de luz novo" }),
          photo(5, { use: "portfolio" }),
          photo(6, { use: "portfolio" }),
          photo(7),
        ],
      },
    });
    const config = parse(draft);
    const gallery = config.sections.find((section) => section.id === "galeria");
    expect(gallery?.id === "galeria" && gallery.content.images.map((image) => image?.alt)).toEqual([
      "Foto 7",
    ]);
    const pairs = config.pages.find((page) => page.id === "antes-depois");
    expect(pairs?.enabled).toBe(true);
    expect(pairs?.id === "antes-depois" && pairs.content.items[0]?.before.alt).toBe("Foto 2");
    const work = config.pages.find((page) => page.id === "portfolio");
    expect(work?.enabled).toBe(true);
    expect(work?.id === "portfolio" && work.content.items[0]?.title).toBe("Quadro de luz novo");
  });

  it("adds the about extras and the areas served from the answers", () => {
    const config = parse(
      base("eletricista", {
        sections: ["sobre", "contato"],
        content: {
          about: { history: "Começamos em 2001.", values: ["Pontualidade"], numbers: [] },
        },
        contact: {
          whatsapp: "5535999990000",
          hasFixedAddress: false,
          serviceArea: ["Centro", "Fernandes"],
          openingHours: { mode: "byAppointment", rules: [] },
        },
      }),
    );
    const about = config.pages.find((page) => page.id === "sobre");
    expect(about?.id === "sobre" && about.content.history).toBe("Começamos em 2001.");
    expect(config.pages.find((page) => page.id === "areas-atendidas")?.enabled).toBe(true);
  });

  it("checks the new answers with the content step's schema", () => {
    expect(
      contentAnswersSchema.safeParse({
        services: [],
        highlights: [],
        faq: [],
        testimonials: [],
        photos: [],
        catalog: { cardapio: [{ name: "x".repeat(61) }] },
      }).success,
    ).toBe(false);
    expect(
      contentAnswersSchema.safeParse({
        services: [],
        highlights: [],
        faq: [],
        testimonials: [],
        photos: [],
        about: { numbers: [{ value: "25 anos", label: "de bairro" }], values: [] },
        team: [{ name: "Ana", role: "Confeiteira" }],
      }).success,
    ).toBe(true);
  });

  it("tells the client what would earn a page, closest first", () => {
    const draft = base("padaria", {
      content: {
        photos: [photo(1, { use: "hero" }), ...[2, 3, 4, 5, 6, 7].map((n) => photo(n))],
        catalog: { cardapio: [{ name: "Pão de queijo" }] },
      },
    });
    expect(pageTips(draft)).toEqual([
      "Adicione mais 3 fotos para ganhar a página Galeria.",
      "Adicione mais 6 itens para ganhar a página Cardápio.",
    ]);
    const portfolio = base("fotografo-eventos", {
      sections: ["contato"],
      pages: ["portfolio"],
      content: { photos: [photo(1, { use: "portfolio" })] },
    });
    expect(pageTips(portfolio)).toEqual([
      "Adicione mais 2 trabalhos para mostrar Portfólio no site.",
    ]);
  });
});

describe("any config version", () => {
  it("reads the 1.2 example and a 1.3 config alike", () => {
    const twelve = safeParseAnySiteConfig(example());
    expect(twelve.success && twelve.data.schemaVersion).toBe("1.2");
    const thirteen = safeParseAnySiteConfig(formToSiteConfig13(base("padaria")));
    expect(thirteen.success && thirteen.data.schemaVersion).toBe("1.3");
    expect(safeParseAnySiteConfig({ schemaVersion: "1.3" }).success).toBe(false);
  });
});

describe("review fixes (E56 PR 5b)", () => {
  it("keeps Sobre and Galeria on for families that had them by default", () => {
    expect(sectionsOf(base("buffet-festas"))).toEqual(expect.arrayContaining(["sobre", "galeria"]));
    expect(sectionsOf(base("reforco-escolar"))).toContain("sobre");
  });

  it("puts photos tagged for a page that is off back in the gallery", () => {
    const draft = base("fotografo-eventos", {
      pages: [],
      sections: ["galeria", "contato"],
      content: {
        photos: [
          photo(1, { use: "hero" }),
          photo(2, { use: "portfolio" }),
          photo(3, { use: "antes" }),
        ],
      },
    } as Partial<FormDraft>);
    const config = siteConfig13Schema.parse(formToSiteConfig13(draft));
    const gallery = config.sections.find((section) => section.id === "galeria");
    expect(gallery?.enabled).toBe(true);
    expect(JSON.stringify(gallery)).toContain(photo(2).assetId);
    expect(JSON.stringify(gallery)).toContain(photo(3).assetId);
  });

  it("shows the history as the about text when nothing else describes the business", () => {
    const draft = base("eletricista", {
      sections: ["sobre", "contato"],
      content: { about: { history: "Começamos em 1998 numa garagem." } },
    } as Partial<FormDraft>);
    draft.business = { ...draft.business, description: "" };
    const config = siteConfig13Schema.parse(formToSiteConfig13(draft));
    const about = config.sections.find((section) => section.id === "sobre");
    expect(about?.enabled).toBe(true);
    expect(JSON.stringify(about)).toContain("Começamos em 1998");
    const extras = config.pages.find((page) => page.id === "sobre");
    expect(JSON.stringify(extras ?? {})).not.toContain("Começamos em 1998");
  });
});

describe("rich footer marker (E57 PR 4)", () => {
  const v13Example = () =>
    JSON.parse(
      readFileSync(
        new URL("../../../../docs/site-config.example.v13.json", import.meta.url),
        "utf8",
      ),
    );

  it("marks a form config with the unified footer (E58 PR 4)", () => {
    const config = siteConfig13Schema.parse(formToSiteConfig13(base("padaria")));
    expect(config.design.footer).toBe("unified");
  });

  it("still accepts a stored config with the E57 rich footer", () => {
    const stored = v13Example();
    stored.design.footer = "rich";
    expect(siteConfig13Schema.safeParse(stored).success).toBe(true);
  });

  it("accepts a stored config without the footer marker", () => {
    const stored = v13Example();
    delete stored.design.footer;
    expect(siteConfig13Schema.safeParse(stored).success).toBe(true);
  });

  it("rejects an unknown footer value", () => {
    const stored = v13Example();
    stored.design.footer = "big";
    expect(siteConfig13Schema.safeParse(stored).success).toBe(false);
  });
});

describe("rich sections marker (E57 PR 5)", () => {
  const v13Example = () =>
    JSON.parse(
      readFileSync(
        new URL("../../../../docs/site-config.example.v13.json", import.meta.url),
        "utf8",
      ),
    );

  it("marks a form config with the rich sections", () => {
    const config = siteConfig13Schema.parse(formToSiteConfig13(base("padaria")));
    expect(config.design.sections).toBe("rich");
  });

  it("accepts a stored config without the sections marker", () => {
    const stored = v13Example();
    delete stored.design.sections;
    expect(siteConfig13Schema.safeParse(stored).success).toBe(true);
  });

  it("rejects an unknown sections value", () => {
    const stored = v13Example();
    stored.design.sections = "plain";
    expect(siteConfig13Schema.safeParse(stored).success).toBe(false);
  });
});
