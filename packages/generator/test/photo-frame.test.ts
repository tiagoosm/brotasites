import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { cleanImage, photoFrame, photoFrameOrNone } from "../src/image-pipeline.js";
import { syntheticPhoto } from "../src/synthetic-photos.js";

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
};

// E58 PR 3: what the immersive hero needs from a photo: where its subject is (sharp's attention
// strategy) and how dark and how bright the part under the text gets.
describe("photo frame", () => {
  it("finds the subject off-center", async () => {
    const frame = await photoFrame(await syntheticPhoto("subject-left"));
    expect(frame.focus.x).toBeLessThan(30);
    expect(frame.focus.y).toBeLessThan(45);
  });

  // E64: the point was read against the wrong size, and drifted to the edge on big photos.
  it("finds the same subject whatever the size of the photo", async () => {
    const photo = await syntheticPhoto("subject-left");
    const [small, big] = await Promise.all(
      [500, 2000].map(async (width) => photoFrame(await sharp(photo).resize(width).toBuffer())),
    );
    expect(Math.abs((small?.focus.x ?? 0) - (big?.focus.x ?? 100))).toBeLessThan(8);
    expect(Math.abs((small?.focus.y ?? 0) - (big?.focus.y ?? 100))).toBeLessThan(8);
  });

  it("finds a subject on the right", async () => {
    const frame = await photoFrame(await syntheticPhoto("bright-wide"));
    expect(frame.focus.x).toBeGreaterThan(55);
  });

  it("measures the darkest and brightest color under the text, channel by channel", async () => {
    const bright = await photoFrame(await syntheticPhoto("bright-wide"));
    const dark = await photoFrame(await syntheticPhoto("dark-wide"));
    expect(luminance(bright.range.dark)).toBeGreaterThan(0.3);
    expect(luminance(dark.range.light)).toBeLessThan(0.3);
    expect(luminance(dark.range.dark)).toBeLessThanOrEqual(luminance(dark.range.light));
  });

  it("measures a busy photo across the whole range", async () => {
    const busy = await photoFrame(await syntheticPhoto("busy-wide"));
    expect(luminance(busy.range.light) - luminance(busy.range.dark)).toBeGreaterThan(0.6);
  });

  it("measures as high as the text can reach: a dark band at 35% of the height counts", async () => {
    const band = await sharp({
      create: { width: 1200, height: 800, channels: 3, background: "#FFFFFF" },
    })
      .composite([
        {
          input: await sharp({
            create: { width: 1200, height: 40, channels: 3, background: "#000000" },
          })
            .png()
            .toBuffer(),
          top: 290,
          left: 0,
        },
      ])
      .jpeg()
      .toBuffer();
    const frame = await photoFrame(band);
    expect(luminance(frame.range.dark)).toBeLessThan(0.05);
  });

  it("gives no measure, never an error, for a photo it cannot read", async () => {
    await expect(photoFrameOrNone(new Uint8Array([1, 2, 3]))).resolves.toBeUndefined();
  });

  it("is kept with a cleaned photo, never with a logo", async () => {
    const photo = await cleanImage(await syntheticPhoto("square-subject"));
    expect(photo.frame?.focus.x).toBeGreaterThan(30);
    const logo = await cleanImage(await syntheticPhoto("square-subject"), { kind: "logo" });
    expect(logo.frame).toBeUndefined();
  });
});
