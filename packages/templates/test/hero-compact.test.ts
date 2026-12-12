import { readFileSync } from "node:fs";
import { type SiteConfig13, siteConfig13Schema } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import { compactHero, heroTags } from "../src/v12/lib/hero-compact";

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

describe("compact hero", () => {
  it("follows the design marker", () => {
    expect(compactHero(example)).toBe(false);
    const compact = { ...example, design: { ...example.design, heroText: "compact" as const } };
    expect(compactHero(compact)).toBe(true);
  });
});

const business = (config: SiteConfig13) => config.business;
