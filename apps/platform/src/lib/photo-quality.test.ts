import { describe, expect, it } from "vitest";
import { photoIssue } from "./photo-quality";

const [width, height] = [120, 90];
/** Grey pixels from a function of the position. */
const pixels = (level: (x: number, y: number) => number) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      data.fill(level(x, y), (y * width + x) * 4, (y * width + x) * 4 + 3);
  return data;
};
const sharp = (low: number, high: number) =>
  pixels((x, y) => (((x >> 3) + (y >> 3)) % 2 ? low : high));
/** The same light and dark areas, with no edge anywhere. */
const soft = pixels((x, y) => 128 + 60 * Math.sin(x / 12) * Math.cos(y / 12));
const issue = (data: ArrayLike<number>, side = 2000) => photoIssue(data, width, height, side);

describe("the hint about a photo (E64)", () => {
  it("says nothing about a good photo, nor about a plain wall", () => {
    expect(issue(sharp(40, 200))).toBeNull();
    expect(issue(pixels(() => 150))).toBeNull();
  });
  it("names the most useful thing to fix", () => {
    expect(issue(sharp(5, 60))).toBe("dark");
    expect(issue(sharp(210, 255))).toBe("bright");
    expect(issue(sharp(40, 200), 640)).toBe("small");
    expect(issue(soft)).toBe("blurry");
  });
});
