import sharp, { type Metadata, type OutputInfo } from "sharp";

// The photo pipeline of docs/security.md (Images). Every photo a client sends goes through it
// on the server before any site uses it:
// - the format is read from the file's own bytes, never from its name or declared type, and
//   only JPEG, PNG and WebP pass (SVG and everything else are refused);
// - size and pixel count are capped (decompression bombs never get decoded);
// - the image is decoded and encoded again as WebP: EXIF (GPS included) and any other
//   metadata are dropped, and whatever was appended or hidden in the file (a "polyglot")
//   does not survive;
// - it comes out at most 2000 px on its long side, turned upright from its EXIF orientation;
// - small and blurry photos get a warning, so the client can send a better one.
// The original stays in the private bucket; only this cleaned copy is ever published.

export const IMAGE_LIMITS = {
  /** Largest file accepted. */
  maxBytes: 10 * 1024 * 1024,
  /** Largest image accepted, in pixels (about 40 megapixels). */
  maxPixels: 40_000_000,
  /** Long side of the cleaned copy. */
  maxSide: 2000,
  /** Under this long side a photo is "weak": variants show it smaller (catalog `isStrongPhoto`). */
  strongSide: 1200,
  /** Photos a gallery may hold. */
  galleryMax: 12,
} as const;

/** Under this Laplacian-based score (on a 512 px greyscale copy) a photo looks blurry. */
const BLUR_THRESHOLD = 0.5;

export type ImageFormat = "jpeg" | "png" | "webp";
export type PhotoLight = "dark" | "balanced" | "bright";
export type PhotoSaturation = "muted" | "balanced" | "vivid";
export type PhotoOrientation = "square" | "portrait" | "landscape";

/** A refused file. The message is shown to the client (pt-BR). */
export class ImageRejected extends Error {}

/** The format a file really has, from its first bytes; null for anything not accepted. */
export function sniffFormat(data: Uint8Array): ImageFormat | null {
  const starts = (bytes: number[], offset = 0) =>
    bytes.every((byte, i) => data[offset + i] === byte);
  if (starts([0xff, 0xd8, 0xff])) return "jpeg";
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return "webp";
  return null;
}

export interface CleanImageOptions {
  /** Logos get background matting; ordinary photos keep their full frame. */
  kind?: "logo" | "image";
}

export interface PhotoEvidence {
  dominantColors: string[];
  light: PhotoLight;
  saturation: PhotoSaturation;
  orientation: PhotoOrientation;
  strong: boolean;
}

export interface CleanImage {
  /** The cleaned copy, always WebP. */
  data: Buffer;
  /** Hex colors found in the image, for brand/visual hints. */
  dominantColors: string[];
  width: number;
  height: number;
  /** The format the client's file really had. */
  sourceFormat: ImageFormat;
  /** Big enough to fill a wide frame. */
  strong: boolean;
  /** pt-BR notes for the client: small or blurry photo. */
  warnings: string[];
  /** Whether a uniform logo background was removed and the image cropped. */
  logoBackgroundRemoved: boolean;
  /** Deterministic visual facts about a photo or a logo. */
  evidence: PhotoEvidence;
}

export async function cleanImage(
  input: Uint8Array,
  options?: CleanImageOptions,
): Promise<CleanImage> {
  if (input.byteLength === 0) throw new ImageRejected("O arquivo está vazio.");
  if (input.byteLength > IMAGE_LIMITS.maxBytes) {
    throw new ImageRejected("Essa foto é grande demais. Envie uma com até 10 MB.");
  }
  const sourceFormat = sniffFormat(input);
  if (!sourceFormat) {
    throw new ImageRejected("Esse arquivo não é uma foto em JPG, PNG ou WebP.");
  }

  const metadataOptions = { limitInputPixels: IMAGE_LIMITS.maxPixels, failOn: "error" as const };
  let metadata: Metadata;
  try {
    metadata = await sharp(input, metadataOptions).metadata();
  } catch {
    throw new ImageRejected("Não foi possível abrir essa foto. Tente outra, em JPG ou PNG.");
  }
  if (metadata.format !== sourceFormat) {
    throw new ImageRejected("Esse arquivo não é uma foto em JPG, PNG ou WebP.");
  }
  if (!metadata.width || !metadata.height) {
    throw new ImageRejected("Não foi possível ler o tamanho dessa foto.");
  }
  if (metadata.width * metadata.height > IMAGE_LIMITS.maxPixels) {
    throw new ImageRejected("Essa foto tem pixels demais. Envie uma foto menor.");
  }

  let data: Buffer;
  let info: OutputInfo;
  try {
    // sharp writes no metadata unless asked to: EXIF, GPS, XMP and ICC comments are dropped.
    ({ data, info } = await sharp(input, metadataOptions)
      .rotate()
      .resize({
        width: IMAGE_LIMITS.maxSide,
        height: IMAGE_LIMITS.maxSide,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true }));
  } catch {
    throw new ImageRejected("Não foi possível preparar essa foto. Tente outra.");
  }

  let width = info.width;
  let height = info.height;
  let logoBackgroundRemoved = false;
  if (options?.kind === "logo") {
    const matte = await matteUniformLogoBackground(data);
    data = matte.data;
    width = matte.width;
    height = matte.height;
    logoBackgroundRemoved = matte.removed;
  }

  const warnings: string[] = [];
  const strong = Math.max(width, height) >= IMAGE_LIMITS.strongSide;
  if (!strong) {
    warnings.push("A foto é pequena: ela vai aparecer em tamanho menor no site.");
  }
  const { data: pixels, info: pixelInfo } = await sharp(data)
    .resize(96, 96, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#FFFFFF" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
  let luminanceTotal = 0;
  let saturationTotal = 0;
  for (let i = 0; i < pixels.length; i += pixelInfo.channels) {
    const r = pixels[i] ?? 0;
    const g = pixels[i + 1] ?? 0;
    const b = pixels[i + 2] ?? 0;
    luminanceTotal += (r * 299 + g * 587 + b * 114) / 1000;
    saturationTotal += Math.max(r, g, b) - Math.min(r, g, b);

    const qr = Math.round(r / 32) * 32;
    const qg = Math.round(g / 32) * 32;
    const qb = Math.round(b / 32) * 32;
    const key = `${Math.min(qr, 255)},${Math.min(qg, 255)},${Math.min(qb, 255)}`;
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
      bucket.count++;
    } else {
      buckets.set(key, { r, g, b, count: 1 });
    }
  }

  const dominantColors = [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .filter((bucket) => bucket.count >= 18)
    .slice(0, 6)
    .map(
      ({ r, g, b, count }) =>
        `#${[r, g, b]
          .map((channel) =>
            Math.round(channel / count)
              .toString(16)
              .padStart(2, "0"),
          )
          .join("")
          .toUpperCase()}`,
    )
    .filter((color) => color !== "#FFFFFF")
    .filter((color, index, list) => list.indexOf(color) === index)
    .slice(0, 3);

  const pixelCount = Math.max(1, pixels.length / pixelInfo.channels);
  const averageLuminance = luminanceTotal / pixelCount;
  const averageSaturation = saturationTotal / pixelCount;
  const light: PhotoLight =
    averageLuminance < 85 ? "dark" : averageLuminance > 170 ? "bright" : "balanced";
  const saturation: PhotoSaturation =
    averageSaturation < 45 ? "muted" : averageSaturation > 105 ? "vivid" : "balanced";
  const ratio = width / height;
  const orientation: PhotoOrientation =
    ratio >= 1.12 ? "landscape" : ratio <= 0.88 ? "portrait" : "square";
  const evidence: PhotoEvidence = {
    dominantColors,
    light,
    saturation,
    orientation,
    strong,
  };

  const { sharpness } = await sharp(data).greyscale().resize(512, 512, { fit: "inside" }).stats();
  if (sharpness < BLUR_THRESHOLD) {
    warnings.push("A foto parece desfocada. Se tiver uma mais nítida, prefira ela.");
  }

  return {
    data,
    dominantColors,
    width,
    height,
    sourceFormat,
    strong,
    warnings,
    logoBackgroundRemoved,
    evidence,
  };
}

interface MatteResult {
  data: Buffer;
  width: number;
  height: number;
  removed: boolean;
}

const colorDistance = (a: readonly number[], r: number, g: number, b: number) =>
  Math.abs((a[0] ?? 0) - r) + Math.abs((a[1] ?? 0) - g) + Math.abs((a[2] ?? 0) - b);

/**
 * Removes a uniform logo background only when it is connected to the four borders.
 * It does not erase an internal color just because that color also appears in the logo.
 */
export async function matteUniformLogoBackground(data: Buffer): Promise<MatteResult> {
  const { data: pixels, info } = await sharp(data)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  if (width < 40 || height < 20 || channels < 4) {
    return { data, width, height, removed: false };
  }

  const cornerPoints: number[][] = [];
  for (const [x, y] of [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ] as const) {
    const offset = (y * width + x) * channels;
    cornerPoints.push([pixels[offset] ?? 0, pixels[offset + 1] ?? 0, pixels[offset + 2] ?? 0]);
  }
  const medianCorner = [0, 1, 2].map((channel) => {
    const values = cornerPoints.map((point) => point[channel] ?? 0).sort((a, b) => a - b);
    return ((values[1] ?? 0) + (values[2] ?? 0)) / 2;
  }) as number[];

  const border: number[] = [];
  for (let x = 0; x < width; x++) {
    border.push(0 + x);
    border.push((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    border.push(y * width);
    border.push(y * width + width - 1);
  }
  const matchingBorder = border.filter((index) => {
    const offset = index * channels;
    return (
      colorDistance(
        medianCorner,
        pixels[offset] ?? 0,
        pixels[offset + 1] ?? 0,
        pixels[offset + 2] ?? 0,
      ) <= 28
    );
  }).length;
  if (matchingBorder / border.length < 0.72) {
    return { data, width, height, removed: false };
  }

  const rgba = Buffer.from(pixels);
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  let removed = 0;

  const seed = (index: number) => {
    if (visited[index]) return;
    const offset = index * channels;
    if (
      colorDistance(medianCorner, rgba[offset] ?? 0, rgba[offset + 1] ?? 0, rgba[offset + 2] ?? 0) >
      28
    )
      return;
    visited[index] = 1;
    queue[tail++] = index;
  };

  for (let x = 0; x < width; x++) {
    seed(x);
    seed((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    seed(y * width);
    seed(y * width + width - 1);
  }

  while (head < tail) {
    const index = queue[head++] as number;
    const x = index % width;
    const y = Math.floor(index / width);
    const offset = index * channels;
    rgba[offset + 3] = 0;
    removed++;

    if (x > 0) seed(index - 1);
    if (x + 1 < width) seed(index + 1);
    if (y > 0) seed(index - width);
    if (y + 1 < height) seed(index + width);
  }

  if (removed / (width * height) < 0.01) {
    return { data, width, height, removed: false };
  }

  let left = width;
  let top = height;
  let right = 0;
  let bottom = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * channels + 3;
      if ((rgba[offset] ?? 0) > 32) {
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x + 1);
        bottom = Math.max(bottom, y + 1);
      }
    }
  }
  if (right <= left || bottom <= top) {
    return { data, width, height, removed: false };
  }

  const cropWidth = right - left;
  const cropHeight = bottom - top;
  if (cropWidth / width > 0.98 && cropHeight / height > 0.98) {
    const matte = await sharp(rgba, { raw: { width, height, channels } })
      .webp({ quality: 92 })
      .toBuffer();
    return { data: matte, width, height, removed: true };
  }

  const matte = await sharp(rgba, { raw: { width, height, channels } })
    .extract({ left, top, width: cropWidth, height: cropHeight })
    .webp({ quality: 92 })
    .toBuffer();
  return { data: matte, width: cropWidth, height: cropHeight, removed: true };
}
