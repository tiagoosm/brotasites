import type { ImageMetadata } from "astro";

// Uploaded files are referenced by id in a 1.2 config. The generator writes each one next to
// the config as `assets/<id>.<ext>`; "@site" points to the config's folder (astro.config.ts).
// A job builds into that same folder, so the photos of a finished build (_astro) are left out.
const modules = import.meta.glob<{ default: ImageMetadata }>(
  ["@site/**/*.{jpg,jpeg,png,webp}", "!@site/**/node_modules/**", "!@site/**/_astro/**"],
  { eager: true },
);

const byId = new Map<string, ImageMetadata>();
for (const [key, module] of Object.entries(modules)) {
  const name = key.replaceAll("\\", "/").split("/").pop() ?? "";
  const id = name.replace(/\.[a-z]+$/i, "");
  if (/^[0-9a-f-]{36}$/i.test(id)) byId.set(id.toLowerCase(), module.default);
}

// E64: where the subject of a photo is, in percent, measured by the job (photo-focus.json).
const focusFiles = import.meta.glob<{ default: Record<string, { x: number; y: number }> }>(
  "@site/assets/photo-focus.json",
  { eager: true },
);
const focusOf = new Map<string, { x: number; y: number }>();
for (const file of Object.values(focusFiles))
  for (const [id, focus] of Object.entries(file.default)) {
    const src = byId.get(id.toLowerCase())?.src;
    if (src) focusOf.set(src, focus);
  }

/** The classes that keep the subject in a cropped frame (site.css), none when it is centered. */
export function focusClasses(image: ImageMetadata): string[] {
  const focus = focusOf.get(image.src);
  if (!focus) return [];
  // Pulled towards the center: when the measure misses the subject, the crop stays reasonable.
  const step = (value: number) => Math.round((50 + (value - 50) * 0.7) / 25) * 25;
  const sides = (["x", "y"] as const).flatMap((axis) =>
    step(focus[axis]) === 50 ? [] : [`subject-${axis}-${step(focus[axis])}`],
  );
  return sides.length ? ["subject", ...sides] : [];
}

/** The local image of an asset id, or undefined when the file is missing. */
export function findAsset(assetId: string | null | undefined): ImageMetadata | undefined {
  return assetId ? byId.get(assetId.toLowerCase()) : undefined;
}

/**
 * A photo good enough to fill a wide frame: at least 1200 px on its long side. Smaller ones are
 * "weak" and variants show them smaller (a framed print instead of a full-width strip).
 */
export function isStrongPhoto(image: ImageMetadata | undefined): boolean {
  return Boolean(image && Math.max(image.width, image.height) >= 1200);
}
