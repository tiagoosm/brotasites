import { readFileSync } from "node:fs";
import { scrimFor, siteConfig13Schema } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import { logoNeedsLight, withImmersive } from "../src/immersive.js";

// E58 PR 3: an immersive direction gets the hero photo's measured crop center and the scrim that
// keeps its text readable; nothing else changes, and every other direction stays as it was.

const example = siteConfig13Schema.parse(
  JSON.parse(
    readFileSync(new URL("../../../docs/site-config.example.v13.json", import.meta.url), "utf8"),
  ),
);
const heroAsset = (() => {
  const hero = example.sections.find((section) => section.id === "hero");
  return hero?.id === "hero" ? hero.content.image?.assetId : undefined;
})();
const immersive = {
  ...example,
  design: {
    ...example.design,
    identity: { ...example.design.identity, heroVariant: "hero-immersive" },
  },
} as typeof example;
const frame = { focus: { x: 22, y: 40 }, luminance: { min: 0.05, max: 0.8 } };

describe("immersive hero at build", () => {
  it("has a hero photo in the example", () => {
    expect(heroAsset).toBeTruthy();
  });

  it("stores the crop center and the scrim for an immersive direction", () => {
    const config = withImmersive(immersive, new Map([[heroAsset as string, frame]]));
    const palette = { ...immersive.design.identity?.palette, ...immersive.design.overrides.colors };
    expect(config.design.heroPhoto).toEqual({
      focus: "22% 40%",
      scrim: scrimFor(palette as { background: string; text: string }, frame.luminance),
    });
    expect(siteConfig13Schema.safeParse(config).success).toBe(true);
  });

  it("assumes the worst photo when the hero photo was not measured", () => {
    const config = withImmersive(immersive, new Map());
    expect(config.design.heroPhoto?.focus).toBe("50% 50%");
  });

  it("leaves every other hero alone", () => {
    expect(withImmersive(example, new Map([[heroAsset as string, frame]]))).toEqual(example);
  });

  it("knows a dark logo on white or transparent needs a light background", () => {
    const logo = (tone: "light" | "dark", background: object) =>
      ({ content: { tone, color: "#111111" }, background }) as Parameters<typeof logoNeedsLight>[0];
    expect(logoNeedsLight(logo("dark", { kind: "transparent" }))).toBe(true);
    expect(logoNeedsLight(logo("dark", { kind: "solid", hex: "#FFFFFF" }))).toBe(true);
    expect(logoNeedsLight(logo("dark", { kind: "solid", hex: "#1B2B3C" }))).toBe(false);
    expect(logoNeedsLight(logo("light", { kind: "transparent" }))).toBe(false);
    expect(logoNeedsLight(undefined)).toBe(false);
  });
});
