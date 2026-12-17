import { describe, expect, it } from "vitest";
import {
  type FormDraft,
  formToSiteConfig13,
  heroDescription,
  heroDescriptionIssues,
  isCompactHero,
  isNameHero,
  NAME_HERO_LIMITS,
  nameHeroIssues,
  nameHeroSources,
  siteConfig13Schema,
  withNameHero,
} from "../../src/v1.3/index.js";

// E58 PR 2: the name hero. The business name, exact, and one line of the client's own facts.

const draft = (
  category: string,
  name: string,
  services: string[] = [],
  extra: Partial<NonNullable<FormDraft["business"]>> = {},
): FormDraft => ({
  business: {
    name,
    category,
    city: "Santa Rita do Sapucaí",
    state: "MG",
    description: "Um negócio de bairro que atende bem quem chega, há muitos anos.",
    ...extra,
  },
  brand: { logoAsset: null, brandColors: [], feelings: [] },
  contact: {
    whatsapp: "5535999990000",
    hasFixedAddress: true,
    street: "Rua das Flores",
    serviceArea: [],
    openingHours: { mode: "byAppointment", rules: [] },
    ...(category === "dentista" ? { registration: { council: "CRO-MG", number: "12345" } } : {}),
  },
  content: { services: services.map((item) => ({ name: item })) },
});

const nameConfig = (input: FormDraft) => {
  const config = withNameHero(siteConfig13Schema.parse(formToSiteConfig13(input)));
  const parsed = siteConfig13Schema.safeParse(config);
  expect(parsed.success, parsed.error?.message).toBe(true);
  return parsed.data as NonNullable<typeof parsed.data>;
};
const hero = (config: ReturnType<typeof nameConfig>) => {
  const section = config.sections.find((item) => item.id === "hero");
  if (section?.id !== "hero") throw new Error("no hero");
  return section.content;
};

describe("hero description", () => {
  it("has the limits the owner set", () => {
    expect(NAME_HERO_LIMITS).toEqual({ items: 3, itemWords: 4, chars: 48 });
  });

  it("joins up to 3 services as typed, in form order", () => {
    expect(heroDescription({ services: ["Corte", "Barba", "Pigmentação", "Sobrancelha"] })).toBe(
      "Corte, Barba e Pigmentação",
    );
    expect(heroDescription({ services: ["Corte", "Barba"] })).toBe("Corte e Barba");
    expect(heroDescription({ services: ["Muay Thai"] })).toBe("Muay Thai");
  });

  it("skips a service over 4 words and drops from the end until the line fits", () => {
    expect(
      heroDescription({
        services: ["Limpeza de pele profunda com extração", "Peeling", "Drenagem"],
      }),
    ).toBe("Peeling e Drenagem");
    expect(
      heroDescription({
        services: ["Coloração e mechas", "Escova progressiva", "Corte feminino moderno"],
      }),
    ).toBe("Coloração e mechas, Escova progressiva");
  });

  it("falls back to the category label in lowercase, and to nothing", () => {
    expect(heroDescription({ services: [], categoryLabel: "Padaria" })).toBe("padaria");
    expect(heroDescription({ services: [] })).toBeUndefined();
    // Only the first letter: the client's own capitals (a place, an acronym) stay.
    expect(heroDescription({ services: [], categoryLabel: "Estúdio de Pilates RJ" })).toBe(
      "estúdio de Pilates RJ",
    );
  });

  it("accepts what it builds and rejects any word the client did not give", () => {
    const sources = { services: ["Corte", "Barba"], categoryLabel: "Barbearia" };
    expect(heroDescriptionIssues("Corte e Barba", sources)).toEqual([]);
    expect(heroDescriptionIssues("barbearia", sources)).toEqual([]);
    expect(heroDescriptionIssues("Corte artesanal e Barba", sources)).toContain("foreign-word");
    expect(heroDescriptionIssues("O melhor corte", sources)).toContain("foreign-word");
  });

  it("rejects too many items, long items and long lines", () => {
    const sources = {
      services: ["Um", "Dois", "Três", "Quatro", "Cinco seis sete oito nove"],
    };
    expect(heroDescriptionIssues("Um, Dois, Três e Quatro", sources)).toContain("items");
    expect(heroDescriptionIssues("Cinco seis sete oito nove", sources)).toContain("item-words");
    const long = { services: ["Aaaaaaaaaaaaaaaaaaaa", "Bbbbbbbbbbbbbbbbbbbb", "Cccccccccc"] };
    expect(
      heroDescriptionIssues("Aaaaaaaaaaaaaaaaaaaa, Bbbbbbbbbbbbbbbbbbbb e Cccccccccc", long),
    ).toContain("chars");
  });
});

describe("name hero config", () => {
  it("keeps compact for configs built from the form, name only when marked", () => {
    const compact = siteConfig13Schema.parse(formToSiteConfig13(draft("barbearia", "Navalha")));
    expect(isCompactHero(compact)).toBe(true);
    expect(isNameHero(compact)).toBe(false);
    const named = nameConfig(draft("barbearia", "Navalha"));
    expect(named.design.heroText).toBe("name");
    expect(isNameHero(named)).toBe(true);
    expect(isCompactHero(named)).toBe(false);
  });

  it.each([
    [
      "barbearia",
      "Barbearia Navalha de Ouro",
      ["Corte", "Barba", "Pigmentação"],
      "Corte, Barba e Pigmentação",
    ],
    [
      "academia",
      "Soldiers Muay Thai",
      ["Muay Thai", "Boxe", "Funcional"],
      "Muay Thai, Boxe e Funcional",
    ],
    ["padaria", "Padaria do Zé", [], "padaria"],
    [
      "dentista",
      "Clínica Sorriso Leve",
      ["Clareamento", "Implante dentário"],
      "Clareamento e Implante dentário",
    ],
    [
      "salao-beleza",
      "Studio Ana Lima",
      ["Corte feminino", "Escova", "Coloração"],
      "Corte feminino, Escova e Coloração",
    ],
  ])("%s: the name exact and the services as the line", (category, name, services, line) => {
    const config = nameConfig(draft(category, name, services));
    expect(hero(config).title).toBe(name);
    expect(hero(config).subtitle).toBe(line);
    expect(nameHeroIssues(config)).toEqual([]);
  });

  it("never cuts a long business name", () => {
    const name = "Centro de Treinamento e Artes Marciais Guerreiros do Vale";
    const config = nameConfig(draft("academia", name, ["Jiu-jitsu"]));
    expect(hero(config).title).toBe(name);
  });

  it("uses the client's own category label", () => {
    const config = nameConfig(
      draft("outro", "Ateliê Linha", [], { categoryLabel: "Ateliê de costura" }),
    );
    expect(hero(config).subtitle).toBe("ateliê de costura");
    expect(nameHeroSources(config).categoryLabel).toBe("Ateliê de costura");
  });

  it("blocks a name hero whose title or line drifts from the answers", () => {
    const config = nameConfig(draft("barbearia", "Navalha", ["Corte", "Barba"]));
    const sections = (title: string, subtitle: string) =>
      config.sections.map((section) =>
        section.id === "hero"
          ? { ...section, content: { ...section.content, title, subtitle } }
          : section,
      );
    const bad = siteConfig13Schema.safeParse({
      ...config,
      sections: sections("Navalha", "Corte premium e Barba"),
    });
    expect(bad.success).toBe(false);
    const renamed = siteConfig13Schema.safeParse({
      ...config,
      sections: sections("O melhor corte", "Corte e Barba"),
    });
    expect(renamed.success).toBe(false);
  });
});
