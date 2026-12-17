import { readFileSync } from "node:fs";
import { type SiteConfig13, siteConfig13Schema } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import {
  compactHero,
  framedArch,
  heroTags,
  heroTitleCap,
  nameCharsClass,
  nameHero,
} from "../src/v12/lib/hero-compact";

// E57 PR 3: the compact hero's tags come only from facts the client gave, at most 3.

const example = siteConfig13Schema.parse(
  JSON.parse(
    readFileSync(new URL("../../../docs/site-config.example.v13.json", import.meta.url), "utf8"),
  ),
);

function withBusiness(change: (business: SiteConfig13["business"]) => void): SiteConfig13 {
  const config = structuredClone(example);
  change(config.business);
  return config;
}

describe("hero tags", () => {
  it("gives the district, the founding year and the hours summary, in that order", () => {
    const config = withBusiness((business) => {
      business.address.district = "Centro";
      business.foundedYear = 1998;
      business.openingHours = { mode: "always" } as SiteConfig13["business"]["openingHours"];
    });
    expect(heroTags(config)).toEqual(["Centro", "Desde 1998", "Aberto 24 horas"]);
  });

  it("falls back to the city and skips the facts the client did not give", () => {
    const config = withBusiness((business) => {
      business.address.district = undefined;
      business.foundedYear = undefined;
      business.openingHours = {
        mode: "byAppointment",
      } as SiteConfig13["business"]["openingHours"];
    });
    expect(heroTags(config)).toEqual([
      business(config).address.city,
      "Atendimento com hora marcada",
    ]);
  });

  it("uses the city when the district is too long for a tag, and drops a long city too", () => {
    const longDistrict = withBusiness((business) => {
      business.address.district = "Conjunto Habitacional Presidente Juscelino Kubitschek";
      business.address.city = "Porto Alegre";
    });
    expect(heroTags(longDistrict)[0]).toBe("Porto Alegre");
    const longCity = withBusiness((business) => {
      business.address.district = undefined;
      business.address.city = "São José dos Campos do Alto Paranapanema";
      business.foundedYear = 2001;
    });
    expect(heroTags(longCity)[0]).toBe("Desde 2001");
  });

  it("gives nothing without facts", () => {
    const config = withBusiness((business) => {
      business.address = { ...business.address, district: undefined, city: "" };
      business.foundedYear = undefined;
      business.openingHours = { mode: "schedule", rules: [] } as never;
    });
    expect(heroTags(config)).toEqual([]);
  });

  it("never gives more than 3 and keeps each one whole", () => {
    const tags = heroTags(example);
    expect(tags.length).toBeLessThanOrEqual(3);
    for (const tag of tags) expect(tag).not.toMatch(/…$/);
  });
});

describe("hero title cap", () => {
  it("draws a short title large and a long one smaller", () => {
    expect(heroTitleCap("Pão quentinho todo", 0.5)).toBe("hero-cap-52");
    expect(heroTitleCap("Pão de fermentação natural assado todo dia", 0.5)).toBe("hero-cap-40");
  });

  it("shrinks the title in a wide display font so it keeps to two or three lines", () => {
    // Syne (0.84 em per character): three lines at 52px pushed the text past 45% of the hero.
    expect(heroTitleCap("Tinta Preta Tattoo", 0.84)).toBe("hero-cap-44");
  });

  it("keeps the longest word whole in the text column", () => {
    // "Sobrancelhas" broke as "Sobrancelh/as" at 44px in Syne.
    expect(heroTitleCap("Olhar Design de Sobrancelhas", 0.84)).toBe("hero-cap-36");
  });

  it("never goes below 28px", () => {
    expect(heroTitleCap("Desenvolvimentos extraordinariamente", 0.99)).toBe("hero-cap-28");
  });
});

describe("compact hero", () => {
  it("follows the design marker", () => {
    expect(compactHero(example)).toBe(false);
    const compact = { ...example, design: { ...example.design, heroText: "compact" as const } };
    expect(compactHero(compact)).toBe(true);
  });
});

const business = (config: SiteConfig13) => config.business;

describe("name hero (E58 PR 2)", () => {
  const named = { ...example, design: { ...example.design, heroText: "name" as const } };

  it("draws the compact composition, without tags", () => {
    expect(compactHero(named)).toBe(true);
    expect(nameHero(named)).toBe(true);
    expect(nameHero(example)).toBe(false);
    expect(heroTags(named)).toEqual([]);
  });

  it("keeps a long name to 2 lines by drawing it smaller", () => {
    const name = "Centro de Treinamento e Artes Marciais Guerreiros do Vale";
    const three = Number(heroTitleCap(name, 0.55).slice("hero-cap-".length));
    const two = Number(heroTitleCap(name, 0.55, 2).slice("hero-cap-".length));
    expect(two).toBeLessThan(three);
  });

  it("draws the name bigger than a compact title, the hero having less text", () => {
    expect(heroTitleCap("Padaria do Zé", 0.55)).toBe("hero-cap-52");
    expect(heroTitleCap("Padaria do Zé", 0.55, 2)).toBe("hero-cap-64");
    expect(heroTitleCap("Barbearia Navalha de Ouro", 0.55)).toBe("hero-cap-44");
    expect(heroTitleCap("Barbearia Navalha de Ouro", 0.55, 2)).toBe("hero-cap-48");
  });

  it("gives the name's length as a class, rounded up to 4 characters", () => {
    expect(nameCharsClass("Padaria do Zé")).toBe("name-c16");
    expect(nameCharsClass("Zé")).toBe("name-c12");
    expect(nameCharsClass("x".repeat(80))).toBe("name-c80");
  });
});

describe("arch hero on a rectangle (E58 PR 3)", () => {
  const named = { ...example, design: { ...example.design, heroText: "name" as const } };
  const compact = { ...example, design: { ...example.design, heroText: "compact" as const } };

  it("frames the photo as a rectangle in directions drawn since the name hero", () => {
    expect(framedArch("arch", named)).toBe(true);
  });

  it("keeps the arch of older directions and leaves the other layouts alone", () => {
    expect(framedArch("arch", compact)).toBe(false);
    expect(framedArch("split", named)).toBe(false);
  });
});
