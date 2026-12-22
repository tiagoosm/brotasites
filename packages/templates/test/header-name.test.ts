import { readFileSync } from "node:fs";
import { type SiteConfig13, siteConfig13Schema } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import { headerName, longestWordEm } from "../src/v12/lib/header-name";

// How the header fits the business name on phones; e2e/header-name.spec.ts checks the result.

const example = siteConfig13Schema.parse(
  JSON.parse(
    readFileSync(new URL("../../../docs/site-config.example.v13.json", import.meta.url), "utf8"),
  ),
);

function classesFor(name: string, fontPair = "fraunces-manrope", markStyle = "monogram-circle") {
  const config: SiteConfig13 = structuredClone(example);
  config.business.name = name;
  config.navigation.ctaLabel = "Chamar no WhatsApp";
  Object.assign(config.design.identity ?? {}, { fontPair, markStyle });
  config.design.overrides = {};
  return headerName(config, { hasLogo: false, hasMenu: true })?.classes;
}

describe("header name", () => {
  it("measures the longest word, capitals wider than lowercase", () => {
    expect(longestWordEm("Doce Lar Confeitaria", 0.5)).toBe(longestWordEm("Confeitaria", 0.5));
    expect(longestWordEm("CONFEITARIA", 0.5)).toBeGreaterThan(longestWordEm("Confeitaria", 0.5));
  });

  it("leaves a header with the logo alone as it was", () => {
    expect(headerName(example, { hasLogo: true })).toBeNull();
  });

  it("keeps the mark beside a short name", () => {
    expect(classesFor("Zé")).toEqual(["has-name", "has-menu"]);
  });

  it("drops the mark on the smallest phones first, and in wide fonts on every phone", () => {
    expect(classesFor("Doce Lar Confeitaria")).toContain("name-tight-small");
    expect(classesFor("Doce Lar Confeitaria", "syne-manrope")).toContain("name-tight");
  });

  it("gives a very long word a row of its own, with or without a mark", () => {
    const long = "Superpadariaconfeitariaartesanalbrasileira";
    expect(classesFor(long)).toContain("name-row");
    expect(classesFor(long, "fraunces-manrope", "wordmark")).toContain("name-row");
  });
});
