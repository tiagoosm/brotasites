import { describe, expect, it } from "vitest";
import { ordersItems } from "../src/v12/lib/rich";
import { richTones } from "../src/v12/lib/theme";

// The hero is always on the base tone, so it counts as the tone before the first section.
describe("rich section tones (E57 PR 5)", () => {
  it("puts the closing call on the brand tone", () => {
    expect(richTones(["surface", "surface", "base"], ["sobre", "cta-final", "contato"])).toEqual([
      "surface",
      "brand",
      "base",
    ]);
  });

  it("moves a brand neighbor of the closing call to the surface tone", () => {
    expect(richTones(["brand", "base", "brand"], ["faq", "cta-final", "contato"])).toEqual([
      "surface",
      "brand",
      "surface",
    ]);
  });

  it("never repeats the tone before, the hero included", () => {
    expect(
      richTones(["base", "base", "inverse", "inverse"], ["sobre", "faq", "galeria", "contato"]),
    ).toEqual(["surface", "base", "inverse", "base"]);
  });

  it("keeps a rhythm that already alternates", () => {
    expect(richTones(["surface", "base", "inverse"], ["sobre", "faq", "contato"])).toEqual([
      "surface",
      "base",
      "inverse",
    ]);
  });

  it("keeps a closing call that draws its own base tone, and moves its neighbors off it", () => {
    expect(
      richTones(["base", "surface", "base"], ["sobre", "cta-final", "contato"], "base"),
    ).toEqual(["surface", "base", "surface"]);
  });
});

describe("order buttons per item (E57 PR 5)", () => {
  const config = (family: string, sections?: "rich") =>
    ({ business: { family }, design: { sections } }) as unknown as Parameters<
      typeof ordersItems
    >[0];

  it("offers Pedir on items of food and retail businesses with rich sections", () => {
    expect(ordersItems(config("food", "rich"))).toBe(true);
    expect(ordersItems(config("retail", "rich"))).toBe(true);
  });

  it("never on services of health, beauty or professionals, nor without the marker", () => {
    expect(ordersItems(config("health", "rich"))).toBe(false);
    expect(ordersItems(config("beauty", "rich"))).toBe(false);
    expect(ordersItems(config("professionals", "rich"))).toBe(false);
    expect(ordersItems(config("food"))).toBe(false);
  });
});
