import { describe, expect, it } from "vitest";
import {
  blockedTopic,
  businessAnswersSchema,
  categories,
  categoryNotOpen,
  contactAnswersSchema,
  contentAnswersSchema,
  type FormDraft,
  formToSiteConfig,
  missingToGenerate,
  OPEN_LAUNCH_WAVE,
  reclassifyLegacyCategory,
  sectionsOf,
  siteConfigSchema,
} from "../../src/v1.2/index.js";

const photo = (n: number, extra: object = {}) => ({
  assetId: `0b6f2a4e-5c1d-4e8a-9f3b-2d7c6a1e4b9${n}`,
  alt: `Foto ${n}`,
  ...extra,
});

const padaria: FormDraft = {
  business: {
    name: "Padaria do Zé",
    category: "padaria",
    city: "Santa Rita do Sapucaí",
    state: "MG",
    description: "Padaria de bairro com pães de fermentação natural desde 1998",
    foundedYear: 1998,
    story: { origin: "O Zé começou vendendo pão na porta de casa", bestseller: "Pão de queijo" },
  },
  brand: { logoAsset: null, brandColors: ["#B45309"], feelings: ["acolhedor"] },
  content: {
    services: [
      { name: "Pães artesanais", description: "Feitos todas as manhãs", price: "R$ 12,90" },
    ],
    faq: [{ question: "Fazem encomendas?", answer: "Sim, com 2 dias de antecedência." }],
    photos: [photo(1, { use: "hero" }), photo(2), photo(3, { showsMinor: true })],
  },
  contact: {
    whatsapp: "5535999990000",
    hasFixedAddress: true,
    street: "Rua das Flores",
    number: "123",
    district: "Centro",
    serviceArea: [],
    openingHours: {
      mode: "schedule",
      rules: [{ days: ["mon", "tue"], intervals: [{ open: "06:00", close: "19:00" }] }],
    },
  },
};

describe("formToSiteConfig", () => {
  it("turns the answers into a valid 1.2 config with the client's own words", () => {
    const parsed = siteConfigSchema.safeParse(formToSiteConfig(padaria));
    expect(parsed.success, parsed.error?.message).toBe(true);
    const config = parsed.data;
    const sobre = config?.sections.find((s) => s.id === "sobre");
    expect(sobre?.id === "sobre" && sobre.content.text).toBe(
      "Padaria de bairro com pães de fermentação natural desde 1998. O Zé começou vendendo pão na porta de casa. O mais pedido: Pão de queijo.",
    );
    const hero = config?.sections[0];
    expect(hero?.id === "hero" && hero.content.cta).toEqual({
      label: "Chamar no WhatsApp",
      action: "whatsapp",
    });
    expect(hero?.id === "hero" && hero.content.image?.assetId).toBe(photo(1).assetId);
  });

  it("leaves out photos of minors without consent and turns off sections without content", () => {
    const config = siteConfigSchema.parse(
      formToSiteConfig({
        ...padaria,
        sections: ["sobre", "servicos", "galeria", "depoimentos", "diferenciais", "contato"],
      }),
    );
    const gallery = config.sections.find((s) => s.id === "galeria");
    expect(gallery?.id === "galeria" && gallery.content.images.map((i) => i.assetId)).toEqual([
      photo(2).assetId,
    ]);
    expect(config.sections.find((s) => s.id === "depoimentos")?.enabled).toBe(false);
    expect(config.sections.find((s) => s.id === "diferenciais")?.enabled).toBe(false);
    expect(config.sections.find((s) => s.id === "faq")?.enabled).toBe(false);
  });

  it("uses the next channel when there is no WhatsApp, and the service area without an address", () => {
    const config = siteConfigSchema.parse(
      formToSiteConfig({
        ...padaria,
        contact: {
          phone: "3535550000",
          hasFixedAddress: false,
          serviceArea: ["Centro"],
          openingHours: { mode: "always", rules: [] },
        },
      }),
    );
    expect(config.sections[0]?.id === "hero" && config.sections[0].content.cta?.action).toBe(
      "phone",
    );
    expect(config.business.serviceArea).toEqual(["Centro"]);
    expect(config.business.address.street).toBeUndefined();
  });

  it("keeps only the assets that exist", () => {
    const config = siteConfigSchema.parse(
      formToSiteConfig(padaria, { availableAssets: new Set([photo(2).assetId]) }),
    );
    expect(config.sections[0]?.id === "hero" && config.sections[0].content.image?.assetId).toBe(
      photo(2).assetId,
    );
    const none = siteConfigSchema.parse(formToSiteConfig(padaria, { availableAssets: new Set() }));
    expect(none.sections[0]?.id === "hero" && none.sections[0].content.image).toBeNull();
  });
});

describe("form checks", () => {
  it("lists what is missing to generate", () => {
    // E59: the photo of a minor without the guardian's consent.
    expect(missingToGenerate(padaria)).toEqual([
      "a autorização das pessoas que aparecem nas fotos (passo 4)",
    ]);
    const agreed = { ...padaria, content: { ...padaria.content, photos: [photo(1)] } };
    expect(missingToGenerate(agreed)).toEqual([]);
    expect(missingToGenerate({ business: { name: "X", description: "curta" } })).toEqual([
      "o tipo de negócio",
      "a cidade e o estado",
      "um contato (WhatsApp, telefone ou e-mail)",
      "um serviço ou uma descrição com pelo menos 60 caracteres",
    ]);
  });

  it("refuses blocked topics and categories not open yet", () => {
    expect(blockedTopic("Loja do Beto", "Vendemos vapes e pods descartáveis")).toBe(
      "cigarro eletrônico e tabaco",
    );
    expect(blockedTopic("Padaria", "Pão quente")).toBeNull();
    expect(categoryNotOpen("padaria")).toBeNull();
  });

  it("opens every category of every wave (E38), and can still close one", () => {
    expect(OPEN_LAUNCH_WAVE).toBe(3);
    for (const category of categories) expect(categoryNotOpen(category.id), category.id).toBeNull();
    expect(categoryNotOpen("psicologia", new Set(["psicologia"]))).toMatch(/Ainda não/);
    // A smaller open wave still closes the later ones.
    expect(categoryNotOpen("advogado", new Set(), 2)).toMatch(/Ainda não/);
    expect(categoryNotOpen("idiomas", new Set(), 2)).toBeNull();
  });

  it("suggests the family's sections until the client chooses", () => {
    // E56: the family's recommended pages decide; a food site leads with its menu page.
    expect(sectionsOf({ business: { category: "padaria" } })).toEqual([
      "galeria",
      "contato",
      "sobre",
      "cta-final",
    ]);
    expect(sectionsOf({ sections: ["hero", "faq"] })).toEqual(["faq"]);
  });

  it("validates contact and photo consent", () => {
    expect(
      contactAnswersSchema.safeParse({
        hasFixedAddress: false,
        serviceArea: [],
        openingHours: { mode: "always", rules: [] },
      }).success,
    ).toBe(false);
    const content = contentAnswersSchema.safeParse({
      services: [],
      highlights: [],
      faq: [],
      testimonials: [],
      photos: [photo(1, { showsPeople: true })],
    });
    expect(content.error?.issues[0]?.message).toBe(
      "Confirme que as pessoas da foto autorizaram o uso.",
    );
  });

  it("explains every problem in Portuguese", () => {
    const long = "x".repeat(900);
    const issues = [
      businessAnswersSchema.safeParse({ name: "", city: long, description: long }),
      contentAnswersSchema.safeParse({
        services: [{ name: "", price: long }],
        highlights: [{ title: "" }, { title: long }],
        faq: [{ question: "", answer: "" }],
        testimonials: [{ name: "", text: "" }],
        photos: [],
      }),
      contactAnswersSchema.safeParse({
        hasFixedAddress: false,
        serviceArea: ["x"],
        openingHours: { mode: "always", rules: [] },
        registration: { council: "", number: "" },
      }),
    ].flatMap((result) => result.error?.issues ?? []);
    expect(issues.length).toBeGreaterThan(8);
    for (const issue of issues) {
      expect(issue.message, issue.path.join(".")).not.toMatch(/expected|too (big|small)|invalid/i);
    }
  });
});

describe("categories without a dead end (E56)", () => {
  it("keeps the label the client typed in the draft and the config", () => {
    const draft: FormDraft = {
      ...padaria,
      business: { ...padaria.business, category: "muay-thai", categoryLabel: "Muay thai feminino" },
    };
    expect(businessAnswersSchema.safeParse({ ...draft.business }).success).toBe(true);
    const config = siteConfigSchema.parse(formToSiteConfig(draft, { availableAssets: new Set() }));
    expect(config.business.categoryLabel).toBe("Muay thai feminino");
    expect(config.business.family).toBe("education");
  });

  it("never lets a blocked label through, nor one the config would refuse (review E56)", () => {
    const blocked: FormDraft = {
      ...padaria,
      business: {
        ...padaria.business,
        category: "artes-marciais",
        categoryLabel: "cassino online",
      },
    };
    expect(missingToGenerate(blocked).join(" ")).toMatch(/apostas/);
    const short: FormDraft = {
      ...padaria,
      business: { ...padaria.business, category: "padaria", categoryLabel: "x" },
    };
    expect(businessAnswersSchema.safeParse(short.business).success).toBe(false);
    const config = siteConfigSchema.parse(formToSiteConfig(short, { availableAssets: new Set() }));
    expect(config.business.categoryLabel).toBeUndefined();
    const long: FormDraft = {
      ...padaria,
      business: { ...padaria.business, category: "padaria", categoryLabel: "y".repeat(80) },
    };
    expect(
      siteConfigSchema.parse(formToSiteConfig(long, { availableAssets: new Set() })).business
        .categoryLabel,
    ).toBeUndefined();
  });

  it("sees through invisible characters and look-alike letters", () => {
    expect(blockedTopic("c\u200bassino online")).toBe("apostas e jogos de azar");
    expect(blockedTopic("c\u0430ssino")).toBe("apostas e jogos de azar");
    expect(blockedTopic("v\u0430pe")).toBe("cigarro eletrônico e tabaco");
  });

  it("lets caregivers through and still blocks adult companions", () => {
    for (const text of [
      "acompanhante de idosa",
      "acompanhante para idosos",
      "acompanhante de crianças",
      "acompanhante hospitalar",
      "acompanhante terapêutico",
    ]) {
      expect(blockedTopic(text), text).toBeNull();
    }
    expect(blockedTopic("acompanhantes de luxo")).toBe("conteúdo adulto");
  });

  it("limits the typed label to 60 characters", () => {
    const parsed = businessAnswersSchema.safeParse({
      ...padaria.business,
      categoryLabel: "x".repeat(61),
    });
    expect(parsed.success).toBe(false);
  });

  it("no longer accepts 'outro' from the form", () => {
    expect(
      businessAnswersSchema.safeParse({ ...padaria.business, category: "outro" }).success,
    ).toBe(false);
    expect(
      missingToGenerate({ ...padaria, business: { ...padaria.business, category: "outro" } }),
    ).toContain("o tipo de negócio");
  });

  it("reclassifies an old 'outro' draft from its name and description", () => {
    const old: FormDraft = {
      business: { name: "CT Leão", category: "outro", description: "Aulas de muay thai e boxe" },
    };
    const read = reclassifyLegacyCategory(old);
    expect(read.business?.category).toBe("muay-thai");
    expect(read.business?.categoryLabel).toBeUndefined();
  });

  it("clears an old 'outro' it cannot place, so the form asks again", () => {
    const read = reclassifyLegacyCategory({ business: { name: "Xyz", category: "outro" } });
    expect(read.business?.category).toBeUndefined();
  });

  it("leaves any other draft untouched", () => {
    expect(reclassifyLegacyCategory(padaria)).toBe(padaria);
    const empty: FormDraft = {};
    expect(reclassifyLegacyCategory(empty)).toBe(empty);
  });
});
