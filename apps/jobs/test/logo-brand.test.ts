import { readFileSync } from "node:fs";
import { logoHeader } from "@brotasites/catalog";
import type { DesignFeatures } from "@brotasites/engine";
import type { LogoFacts } from "@brotasites/generator";
import { type SiteConfig13, siteConfig13Schema } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import { withSmartLogo } from "../src/logo-brand.js";

// E57 PR 2: the build stores brand.logo and brand.fontMatch only for directions drawn after the
// smart logo (features.smartLogo), from the palette as it ends (overrides included).

const example = siteConfig13Schema.parse(
  JSON.parse(
    readFileSync(new URL("../../../docs/site-config.example.v13.json", import.meta.url), "utf8"),
  ),
);
const facts: LogoFacts = {
  background: { kind: "transparent" },
  content: { tone: "light", color: "#F2F2F2" },
  aspect: 3,
  width: 600,
  height: 200,
  shape: "wide",
  lowResolution: false,
};
const features = (extra: Partial<DesignFeatures> = {}) =>
  ({ personality: "acolhedor", ...extra }) as DesignFeatures;
const paletteOf = (config: SiteConfig13) => ({
  ...config.design.identity?.palette,
  ...config.design.overrides.colors,
});

describe("withSmartLogo", () => {
  it("leaves a direction without the marker as it was (old sites never change)", () => {
    const config = withSmartLogo(example, features(), facts);
    expect(config.brand.logo).toBeUndefined();
    expect(config.brand.fontMatch).toBeUndefined();
    expect(config).toEqual(example);
  });

  it("stores the facts and the derived header for a marked direction", () => {
    const config = withSmartLogo(example, features({ smartLogo: true }), facts);
    expect(config.brand.logo?.facts).toEqual(facts);
    expect(config.brand.logo?.header).toEqual(
      logoHeader(facts, paletteOf(example) as Parameters<typeof logoHeader>[1]),
    );
    expect(siteConfig13Schema.safeParse(config).success).toBe(true);
  });

  it("derives the header from the palette after the client's overrides", () => {
    const changed: SiteConfig13 = {
      ...example,
      design: { ...example.design, overrides: { colors: { primary: "#14532D" } } },
    };
    const config = withSmartLogo(changed, features({ smartLogo: true }), facts);
    expect(config.brand.logo?.header).toEqual(
      logoHeader(facts, paletteOf(changed) as Parameters<typeof logoHeader>[1]),
    );
  });

  it("copies the font match the direction recorded", () => {
    const fontMatch = {
      fontId: "archivo",
      confidence: 0.82,
      reason: "Letras sem serifa.",
      hasText: false,
      applied: true,
    };
    const config = withSmartLogo(example, features({ smartLogo: true, fontMatch }), facts);
    expect(config.brand.fontMatch).toEqual(fontMatch);
  });

  it("stores nothing without facts or without a logo mark", () => {
    expect(
      withSmartLogo(example, features({ smartLogo: true }), undefined).brand.logo,
    ).toBeUndefined();
    const monogram: SiteConfig13 = {
      ...example,
      design: {
        ...example.design,
        identity: example.design.identity && {
          ...example.design.identity,
          markStyle: "monogram-circle",
        },
      },
    };
    expect(
      withSmartLogo(monogram, features({ smartLogo: true }), facts).brand.logo,
    ).toBeUndefined();
  });

  it("stores whether the logo has letters, for every direction", () => {
    const config = withSmartLogo(example, features({ smartLogo: true, logoHasText: false }), facts);
    expect(config.brand.logo?.hasText).toBe(false);
    expect(siteConfig13Schema.safeParse(config).success).toBe(true);
  });
});
