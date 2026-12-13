import { describe, expect, it } from "vitest";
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
});
