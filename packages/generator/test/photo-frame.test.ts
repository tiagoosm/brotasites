import { describe, expect, it } from "vitest";
import { cleanImage, photoFrame } from "../src/image-pipeline.js";
import { syntheticPhoto } from "../src/synthetic-photos.js";

// E58 PR 3: what the immersive hero needs from a photo: where its subject is (sharp's attention
// strategy) and how dark and how bright the part under the text gets.
describe("photo frame", () => {
  it("finds the subject off-center", async () => {
    const frame = await photoFrame(await syntheticPhoto("subject-left"));
    expect(frame.focus.x).toBeLessThan(40);
  });

  it("finds a subject on the right", async () => {
    const frame = await photoFrame(await syntheticPhoto("bright-wide"));
    expect(frame.focus.x).toBeGreaterThan(55);
  });

  it("measures the darkest and brightest pixels under the text", async () => {
    const bright = await photoFrame(await syntheticPhoto("bright-wide"));
    const dark = await photoFrame(await syntheticPhoto("dark-wide"));
    expect(bright.luminance.min).toBeGreaterThan(0.4);
    expect(dark.luminance.max).toBeLessThan(0.3);
    expect(dark.luminance.min).toBeLessThanOrEqual(dark.luminance.max);
  });

  it("measures a busy photo across the whole range", async () => {
    const busy = await photoFrame(await syntheticPhoto("busy-wide"));
    expect(busy.luminance.max - busy.luminance.min).toBeGreaterThan(0.6);
  });

  it("is kept with a cleaned photo, never with a logo", async () => {
    const photo = await cleanImage(await syntheticPhoto("square-subject"));
    expect(photo.frame?.focus.x).toBeGreaterThan(30);
    const logo = await cleanImage(await syntheticPhoto("square-subject"), { kind: "logo" });
    expect(logo.frame).toBeUndefined();
  });
});
