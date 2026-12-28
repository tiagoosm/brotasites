import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { cleanImage } from "../src/image-pipeline.js";
import { adjustPhoto } from "../src/photo-adjust.js";

// E64: the light and color correction. Real scenes are stood in for by gradients with known levels.

/** A 400 x 300 scene: a horizontal ramp from `low` to `high`, each channel times its cast. */
function ramp(low: number, high: number, cast: [number, number, number] = [1, 1, 1]) {
  const [width, height] = [400, 300];
  const data = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      for (let c = 0; c < 3; c++)
        data[(y * width + x) * 3 + c] = Math.min(
          255,
          Math.round((low + ((high - low) * x) / (width - 1)) * (cast[c] ?? 1)),
        );
  return sharp(data, { raw: { width, height, channels: 3 } })
    .png()
    .toBuffer();
}
const means = async (data: Uint8Array) =>
  (await sharp(data).stats()).channels.slice(0, 3).map((channel) => channel.mean);
const light = async (data: Uint8Array) => (await means(data)).reduce((a, b) => a + b, 0) / 3;

describe("photo correction", () => {
  it("lifts a dark photo, but never makes night into day", async () => {
    const dark = await ramp(5, 90);
    const after = await adjustPhoto(dark);
    const [was, now] = [await light(dark), await light(after)];
    expect(now).toBeGreaterThan(was * 1.25);
    expect(now).toBeLessThan(120);
  });

  it("leaves a well exposed photo as it is", async () => {
    const good = await ramp(4, 250);
    expect(await adjustPhoto(good)).toBe(good);
  });

  it("softens a color cast without changing what color things are", async () => {
    const yellow = await ramp(10, 235, [1.05, 1, 0.88]);
    const [r = 0, , b = 0] = await means(yellow);
    const [r2 = 0, , b2 = 0] = await means(await adjustPhoto(yellow));
    expect(r2 - b2).toBeLessThan((r - b) * 0.7);
    expect(r2 - b2).toBeGreaterThanOrEqual(0);
    // A red wall is red, not a cast.
    const wall = await ramp(60, 235, [1, 0.3, 0.25]);
    const [wr = 0, wg = 0] = await means(await adjustPhoto(wall));
    expect(wr / wg).toBeGreaterThan(2.8);
  });

  it("keeps the frame and the shapes: same size, same order of light", async () => {
    const dark = await ramp(5, 90);
    const { data, info } = await sharp(await adjustPhoto(dark))
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([400, 300]);
    for (let x = 1; x < 400; x++) expect(data[x] ?? 0).toBeGreaterThanOrEqual(data[x - 1] ?? 0);
  });

  it("only runs on the photos that ask for it", async () => {
    const dark = await ramp(5, 90);
    const plain = await cleanImage(dark, { kind: "image" });
    const adjusted = await cleanImage(dark, { kind: "image", adjust: true });
    expect(await light(adjusted.data)).toBeGreaterThan((await light(plain.data)) * 1.2);
    const logo = await cleanImage(dark, { kind: "logo", adjust: true });
    expect(await light(logo.data)).toBeLessThan((await light(plain.data)) * 1.1);
  });
});
