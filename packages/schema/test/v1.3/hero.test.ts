import { describe, expect, it } from "vitest";
import {
  formToSiteConfig13,
  HERO_LIMITS,
  heroTextIssues,
  isCompactHero,
  shortenHero,
  siteConfig13Schema,
} from "../../src/v1.3/index.js";

// E57 PR 3: the compact hero's text limits and the shortening the repair and the fallback use.

describe("hero text limits", () => {
  it("are the ones the owner set", () => {
    expect(HERO_LIMITS).toEqual({ titleWords: 7, titleChars: 48, subtitleChars: 100, tags: 3 });
  });

  it("accepts text within the limits", () => {
    expect(
      heroTextIssues({
        title: "Pão quentinho todo dia",
        subtitle: "Fermentação natural no Centro.",
      }),
    ).toEqual([]);
  });

  it("names each limit passed", () => {
    expect(
      heroTextIssues({
        title: "um dois três quatro cinco seis sete oito",
        subtitle: "a".repeat(101),
      }),
    ).toEqual(["title-words", "subtitle-chars"]);
    expect(heroTextIssues({ title: "x".repeat(49) })).toEqual(["title-chars"]);
    expect(heroTextIssues({ title: "Pão", subtitle: "Pães todo dia. Café também." })).toEqual([
      "subtitle-sentences",
    ]);
  });

  it("does not count abbreviations or prices as sentence ends", () => {
    expect(
      heroTextIssues({ title: "Pão", subtitle: "Na R. das Flores, pão a R$ 12.50 o quilo." }),
    ).toEqual([]);
    expect(
      heroTextIssues({ title: "Pão", subtitle: "Atendimento com a Dra. Ana no Centro." }),
    ).toEqual([]);
  });

  it("does not count address and company abbreviations as sentence ends", () => {
    for (const subtitle of [
      "Rua das Flores, 120, Jd. América.",
      "Ateliê da Profª. Maria em S. Paulo.",
      "Na Av. Brasil, Qd. 4, Lt. 12, Ed. Central.",
      "Loja na Al. Santos, Lj. 3, Pq. das Nações.",
      "Feito pela Silva & Cia. Ltda. no Centro.",
      "Na Vl. Madalena, perto da Est. da Luz.",
      "Atendimento com o Cel. Souza na Gal. Paulista.",
    ]) {
      expect(heroTextIssues({ title: "Pão", subtitle }), subtitle).toEqual([]);
    }
  });
});

describe("shortenHero", () => {
  it("keeps whole words without a dangling connector", () => {
    expect(
      shortenHero({ title: "Padaria e confeitaria artesanal do bairro de Santa Rita" }).title,
    ).toBe("Padaria e confeitaria artesanal do bairro");
  });

  it("keeps the first sentence and ends it with a period", () => {
    const out = shortenHero({
      title: "Pão",
      subtitle: `${"pães de fermentação natural, ".repeat(5)}tudo feito aqui. Café também.`,
    });
    expect(heroTextIssues(out)).toEqual([]);
    expect(out.subtitle).toMatch(/[^,\s]\.$/);
  });

  it("never returns an empty title, even from one long word", () => {
    const out = shortenHero({ title: "x".repeat(70) });
    expect(out.title.length).toBeGreaterThan(0);
    expect(heroTextIssues(out)).toEqual([]);
  });

  it("cuts a subtitle without spaces at the limit", () => {
    expect(heroTextIssues(shortenHero({ title: "Pão", subtitle: "y".repeat(150) }))).toEqual([]);
  });

  it("returns text that already passes unchanged", () => {
    const text = { title: "Pão quentinho", subtitle: "No Centro." };
    expect(shortenHero(text)).toEqual(text);
  });
});

describe("the compact marker in schema 1.3", () => {
  const draft = (name: string) => ({
    business: {
      name,
      category: "padaria",
      city: "Santa Rita do Sapucaí",
      state: "MG" as const,
      description: "Pães de fermentação natural feitos todo dia. Também temos café e bolos.",
    },
    brand: { logoAsset: null, brandColors: [], feelings: [] },
    contact: {
      whatsapp: "5535999990000",
      hasFixedAddress: true,
      street: "Rua das Flores",
      serviceArea: [],
      openingHours: { mode: "byAppointment" as const, rules: [] },
    },
  });

  it("is written by the form and keeps a long name buildable", () => {
    const config = formToSiteConfig13(
      draft("Padaria e Confeitaria Nossa Senhora Aparecida do Bairro Novo"),
    );
    expect(config.design.heroText).toBe("compact");
    const parsed = siteConfig13Schema.safeParse(config);
    expect(parsed.success, parsed.error?.message).toBe(true);
    if (parsed.success) expect(isCompactHero(parsed.data)).toBe(true);
  });

  it("enforces the limits only with the marker", () => {
    const config = formToSiteConfig13(draft("Padaria do Zé"));
    const hero = config.sections.find((section) => section.id === "hero");
    if (!hero) throw new Error("no hero");
    (hero.content as { title: string }).title =
      "Um título bem comprido com muito mais de sete palavras aqui";
    const withMarker = siteConfig13Schema.safeParse(config);
    expect(withMarker.success).toBe(false);
    expect(withMarker.error?.issues).toContainEqual(
      expect.objectContaining({
        path: ["sections", 0, "content", "title"],
        message: "O título do topo passa de 7 palavras.",
      }),
    );
    const { heroText: _marker, ...design } = config.design;
    const without = siteConfig13Schema.safeParse({ ...config, design });
    expect(without.success, without.error?.message).toBe(true);
    if (without.success) expect(isCompactHero(without.data)).toBe(false);
  });
});
