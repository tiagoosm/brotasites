import { describe, expect, it } from "vitest";
import { HERO_SCRIM_MIN_CONTRAST, scrimFindings } from "../src/browser-checks.js";

// E58 PR 3: the immersive hero's text over its photo is measured pixel by pixel; under 4.5:1 it
// is a high finding, which holds the site until the cascade fixes it.

describe("hero scrim contrast", () => {
  it("blocks text under 4.5:1 over the photo", () => {
    const [finding] = scrimFindings(4.2, 360);
    expect(finding).toMatchObject({
      check: "hero-scrim-contrast",
      severity: "high",
      where: "hero",
    });
    expect(finding?.message).toContain("4.2:1");
  });

  it("passes at the AA line and above, and when the hero is not immersive", () => {
    expect(HERO_SCRIM_MIN_CONTRAST).toBe(4.5);
    expect(scrimFindings(4.5, 1280)).toEqual([]);
    expect(scrimFindings(12, 1280)).toEqual([]);
    expect(scrimFindings(undefined, 1280)).toEqual([]);
  });
});
