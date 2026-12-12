import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { siteConfig13Schema } from "../../src/v1.3/index.js";

// E57 PR 2: brand.logo (facts + header decision) and brand.fontMatch, both optional.

// biome-ignore lint/suspicious/noExplicitAny: examples are edited as loose JSON.
type Json = Record<string, any>;
const example: Json = JSON.parse(
  readFileSync(new URL("../../../../docs/site-config.example.v13.json", import.meta.url), "utf8"),
);

const logo = {
  facts: {
    background: { kind: "solid", hex: "#000000" },
    content: { tone: "light", color: "#FFFFFF" },
    aspect: 3.2,
    width: 640,
    height: 200,
    shape: "wide",
    lowResolution: false,
  },
  header: {
    background: "#000000",
    text: "#FFFFFF",
    buttonBg: "#B45309",
    buttonFg: "#FFFFFF",
    plate: null,
    source: "logo",
  },
};
const fontMatch = {
  fontId: "archivo",
  confidence: 0.82,
  reason: "Letras sem serifa, pesadas e em caixa alta.",
  applied: true,
  hasText: true,
};

const withBrand = (extra: Json): Json => {
  const config = structuredClone(example);
  config.brand = { ...config.brand, ...extra };
  return config;
};

describe("brand.logo and brand.fontMatch", () => {
  it("parses a 1.3 config with both", () => {
    expect(siteConfig13Schema.safeParse(withBrand({ logo, fontMatch })).success).toBe(true);
  });

  it("still parses without them", () => {
    expect(siteConfig13Schema.safeParse(withBrand({})).success).toBe(true);
  });

  it("refuses an unknown key in the header decision", () => {
    const bad = { ...logo, header: { ...logo.header, glow: true } };
    expect(siteConfig13Schema.safeParse(withBrand({ logo: bad })).success).toBe(false);
  });

  it("refuses a confidence above 1", () => {
    expect(
      siteConfig13Schema.safeParse(withBrand({ fontMatch: { ...fontMatch, confidence: 1.2 } }))
        .success,
    ).toBe(false);
  });

  it("accepts a complex logo with a plate", () => {
    const complex = {
      facts: { ...logo.facts, background: { kind: "complex", border: "#3366CC" } },
      header: {
        ...logo.header,
        background: "#FAF7F2",
        plate: { color: "#3366CC" },
        source: "site",
      },
    };
    expect(siteConfig13Schema.safeParse(withBrand({ logo: complex })).success).toBe(true);
  });

  it("accepts a line-like logo, black header text and whether the logo has letters", () => {
    const wide = {
      facts: { ...logo.facts, aspect: 140, width: 2100, height: 15 },
      header: { ...logo.header, background: "#3A7BD5", text: "#000000" },
      hasText: false,
    };
    expect(siteConfig13Schema.safeParse(withBrand({ logo: wide })).success).toBe(true);
  });
});
