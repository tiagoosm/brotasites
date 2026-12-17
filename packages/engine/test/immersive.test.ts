import { variants } from "@brotasites/catalog";
import { describe, expect, it } from "vitest";
import { drawDirections, IMMERSIVE_SHARE, immersiveEligible } from "../src/index.js";
import { businesses } from "./fixtures.js";

// E58 PR 3: the immersive hero (the photo is the hero) is offered only with a strong wide or
// square photo, in a family it suits, and with a logo that needs no light background; then about
// 1 in 4 or 5 directions get it.
const wide = { strong: true, orientation: "landscape" as const };
const food = businesses.find((business) => business.family === "food");
if (!food) throw new Error("fixture");

function heroes(
  input: Omit<Parameters<typeof drawDirections>[0], "round">,
  rounds: number,
): string[] {
  const out: string[] = [];
  for (let round = 0; round < rounds; round++) {
    for (const direction of drawDirections({ ...input, round }, variants).directions) {
      out.push(direction.identity.heroVariant);
    }
  }
  return out;
}

describe("immersive hero", () => {
  it("is eligible only with a strong wide or square photo, a suited family and no light logo", () => {
    const base = { ...food, photos: "good" as const, heroPhoto: wide };
    expect(immersiveEligible(base)).toBe(true);
    expect(immersiveEligible({ ...base, heroPhoto: { ...wide, orientation: "square" } })).toBe(
      true,
    );
    expect(immersiveEligible({ ...base, heroPhoto: { ...wide, orientation: "portrait" } })).toBe(
      false,
    );
    expect(immersiveEligible({ ...base, heroPhoto: { ...wide, strong: false } })).toBe(false);
    expect(immersiveEligible({ ...base, heroPhoto: undefined })).toBe(false);
    expect(immersiveEligible({ ...base, family: "professionals" })).toBe(false);
    expect(immersiveEligible({ ...base, logoNeedsLight: true })).toBe(false);
  });

  it("is never drawn when not eligible", () => {
    const drawn = heroes(
      { ...food, photos: "good", heroPhoto: { ...wide, orientation: "portrait" } },
      40,
    );
    expect(drawn).not.toContain("hero-immersive");
  });

  it("is drawn for about 1 in 4 or 5 eligible directions", () => {
    const drawn = heroes({ ...food, photos: "good", heroPhoto: wide }, 100);
    const share = drawn.filter((id) => id === "hero-immersive").length / drawn.length;
    expect(IMMERSIVE_SHARE).toBeCloseTo(0.22, 2);
    expect(share).toBeGreaterThan(0.12);
    expect(share).toBeLessThan(0.34);
  });
});
