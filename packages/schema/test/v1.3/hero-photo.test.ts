import { describe, expect, it } from "vitest";
import { contrastRatio } from "../../src/color.js";
import { IMMERSIVE_TARGET, immersivePhotoOf, scrimFor } from "../../src/v1.3/hero-photo.js";

const light = { background: "#FBF7F0", text: "#1F1A17" };
const dark = { background: "#121417", text: "#F4F1EA" };

const gray = (lum: number) => {
  const c = lum <= 0.0031308 ? lum * 12.92 : 1.055 * lum ** (1 / 2.4) - 0.055;
  const v = Math.round(c * 255)
    .toString(16)
    .padStart(2, "0");
  return `#${v}${v}${v}`;
};
const blend = (alpha: number, bg: string, pixel: string) => {
  const parts = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const a = parts(bg);
  const b = parts(pixel);
  return `#${a
    .map((value, i) => Math.round(alpha * value + (1 - alpha) * (b[i] ?? 0)))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
};

describe("immersive hero scrim", () => {
  it("keeps the text readable over the darkest and brightest pixel", () => {
    for (const palette of [light, dark]) {
      for (const luminance of [
        { min: 0, max: 1 },
        { min: 0.02, max: 0.15 },
        { min: 0.6, max: 0.95 },
      ]) {
        const scrim = scrimFor(palette, luminance);
        expect(scrim).toBeDefined();
        for (const lum of [luminance.min, luminance.max]) {
          const under = blend(scrim as number, palette.background, gray(lum));
          expect(contrastRatio(palette.text, under)).toBeGreaterThanOrEqual(IMMERSIVE_TARGET);
        }
      }
    }
  });

  it("needs less scrim when the photo is already close to the background", () => {
    const easy = scrimFor(light, { min: 0.7, max: 0.95 });
    const hard = scrimFor(light, { min: 0, max: 0.3 });
    expect(easy).toBeLessThan(hard as number);
  });

  it("assumes the worst photo without a measure", () => {
    expect(scrimFor(light, undefined)).toBe(scrimFor(light, { min: 0, max: 1 }));
  });

  it("gives up when even the strongest scrim is not enough", () => {
    expect(scrimFor({ background: "#777777", text: "#000000" }, undefined)).toBeUndefined();
  });

  it("writes the focus as a position and the scrim as a step", () => {
    expect(
      immersivePhotoOf(light, { focus: { x: 18, y: 40 }, luminance: { min: 0.6, max: 0.9 } }),
    ).toEqual({ focus: "18% 40%", scrim: scrimFor(light, { min: 0.6, max: 0.9 }) });
    expect(immersivePhotoOf(light, undefined)?.focus).toBe("50% 50%");
  });
});

describe("design.heroPhoto in schema 1.3", () => {
  it("accepts a measured photo and refuses anything else", async () => {
    const { design13Schema } = await import("../../src/v1.3/site-config.js");
    const shape = design13Schema.shape.heroPhoto;
    expect(shape.safeParse({ focus: "18% 40%", scrim: 0.6 }).success).toBe(true);
    expect(shape.safeParse({ focus: "url(x) 0%", scrim: 0.6 }).success).toBe(false);
    expect(shape.safeParse({ focus: "18% 40%", scrim: 0.61 }).success).toBe(false);
    expect(shape.safeParse({ focus: "120% 40%", scrim: 0.6 }).success).toBe(false);
  });
});
