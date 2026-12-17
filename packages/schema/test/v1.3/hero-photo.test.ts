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

const hex = (rgb: number[]) =>
  `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;

describe("immersive hero scrim", () => {
  it("keeps the text readable over every color between the measured extremes", () => {
    const ranges = [
      { dark: "#000000", light: "#FFFFFF" },
      { dark: gray(0.02), light: gray(0.15) },
      { dark: gray(0.6), light: gray(0.95) },
      { dark: "#000080", light: "#3060FF" },
    ];
    for (const palette of [light, dark]) {
      for (const range of ranges) {
        const scrim = scrimFor(palette, range);
        if (scrim === undefined) continue;
        const lo = [1, 3, 5].map((i) => Number.parseInt(range.dark.slice(i, i + 2), 16));
        const hi = [1, 3, 5].map((i) => Number.parseInt(range.light.slice(i, i + 2), 16));
        for (let n = 0; n < 200; n++) {
          const pixel = hex(lo.map((value, i) => value + ((hi[i] ?? 0) - value) * Math.random()));
          const under = blend(scrim, palette.background, pixel);
          expect(contrastRatio(palette.text, under)).toBeGreaterThanOrEqual(
            IMMERSIVE_TARGET - 0.05,
          );
        }
      }
    }
  });

  it("is not fooled by a saturated color of low luminance (review of E58 PR 3)", () => {
    const blue = { dark: "#0000FF", light: "#0000FF" };
    const scrim = scrimFor(light, blue) as number;
    expect(scrim).toBeDefined();
    expect(
      contrastRatio(light.text, blend(scrim, light.background, "#0000FF")),
    ).toBeGreaterThanOrEqual(IMMERSIVE_TARGET);
  });

  it("needs less scrim when the photo is already close to the background", () => {
    const easy = scrimFor(light, { dark: gray(0.7), light: gray(0.95) });
    const hard = scrimFor(light, { dark: gray(0), light: gray(0.3) });
    expect(easy).toBeLessThan(hard as number);
  });

  it("assumes the worst photo without a measure", () => {
    expect(scrimFor(light, undefined)).toBe(scrimFor(light, { dark: "#000000", light: "#FFFFFF" }));
  });

  it("gives up when even the strongest scrim is not enough", () => {
    expect(scrimFor({ background: "#777777", text: "#000000" }, undefined)).toBeUndefined();
  });

  it("writes the focus as a position and the scrim as a step", () => {
    const range = { dark: gray(0.6), light: gray(0.9) };
    expect(immersivePhotoOf(light, { focus: { x: 18, y: 40 }, range })).toEqual({
      focus: "18% 40%",
      scrim: scrimFor(light, range),
    });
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
