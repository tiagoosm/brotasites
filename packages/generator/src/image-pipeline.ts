import { createHash } from "node:crypto";
import { luminance } from "@brotasites/schema";
import sharp, { type Metadata, type OutputInfo } from "sharp";
import { adjustPhoto } from "./photo-adjust.js";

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
  /** E64: correct the light and the color of a photo (photo-adjust.ts). Never a logo. */
  adjust?: boolean;
}

export interface PhotoEvidence {
  dominantColors: string[];
  light: PhotoLight;
  saturation: PhotoSaturation;
  orientation: PhotoOrientation;
  strong: boolean;
}

/**
 * E58 PR 3: what the immersive hero needs from a photo. `focus` is where sharp's attention
 * strategy puts the subject (percent of the frame); `range` is the darkest and the brightest
 * value of each channel in the photo's lower part, where the hero's text can sit, as two colors.
 */
export interface PhotoFrame {
  focus: { x: number; y: number };
  range: { dark: string; light: string };
}

/**
 * The lower share of the frame the hero's text can sit on, phone or desktop: on the phone the
 * name hero's text block reaches about 62% of the hero, and on a computer a crop centered low
 * maps its first line near 40% of the photo (review of E58 PR 3).
 */
export const FRAME_TEXT_SHARE = 0.7;
/** The copy measured: small details (a sign, a dark doorway) still count at this size. */
const FRAME_SAMPLE = 128;
/** Short side of the copy the subject is looked for in. */
const FOCUS_SAMPLE = 256;

export async function photoFrame(data: Uint8Array): Promise<PhotoFrame> {
  // The point comes in the pixels of the image given, before its own resize: shrink first, so the
  // point and the frame it is a share of are the same picture (E64; it used to land far off).
  const { data: copy, info: whole } = await sharp(data)
    .rotate()
    .resize(FOCUS_SAMPLE, FOCUS_SAMPLE, { fit: "outside" })
    .png()
    .toBuffer({ resolveWithObject: true });
  const { info } = await sharp(copy)
    .resize(FOCUS_SAMPLE, FOCUS_SAMPLE, { fit: "cover", position: "attention" })
    .toBuffer({ resolveWithObject: true });
  const attention = info as { attentionX?: number; attentionY?: number };
  const percent = (value: number | undefined, total: number) =>
    value === undefined ? 50 : Math.round(Math.min(100, Math.max(0, (value / total) * 100)));
  const focus = {
    x: percent(attention.attentionX, whole.width),
    y: percent(attention.attentionY, whole.height),
  };

  const { data: pixels, info: small } = await sharp(data)
    .rotate()
    .resize(FRAME_SAMPLE, FRAME_SAMPLE, { fit: "inside" })
    .flatten({ background: "#FFFFFF" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const top = Math.floor(small.height * (1 - FRAME_TEXT_SHARE));
  const low = [255, 255, 255];
  const high = [0, 0, 0];
  for (let y = top; y < small.height; y++) {
    for (let x = 0; x < small.width; x++) {
      const i = (y * small.width + x) * small.channels;
      for (let c = 0; c < 3; c++) {
        const value = pixels[i + c] ?? 0;
        if (value < (low[c] ?? 255)) low[c] = value;
        if (value > (high[c] ?? 0)) high[c] = value;
      }
    }
  }
  const hex = (rgb: number[]) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  return { focus, range: { dark: hex(low), light: hex(high) } };
}

/** The frame, or none when the photo cannot be measured: a photo is never lost to its measure. */
export function photoFrameOrNone(data: Uint8Array): Promise<PhotoFrame | undefined> {
  return photoFrame(data).catch(() => undefined);
}

/** E58 PR 3: raw RGB pixels of a PNG (the reviewer reads its screenshots with this). */
export async function pngPixels(
  png: Uint8Array,
): Promise<{ data: Buffer; width: number; height: number; channels: number }> {
  const { data, info } = await sharp(png)
    .flatten({ background: "#FFFFFF" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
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
  /** E57 PR 2: what the header needs to know about a logo (logos only). */
  logo?: LogoFacts;
  /** E58 PR 3: subject and light under the text, for the immersive hero (photos only). */
  frame?: PhotoFrame;
}

/** E57 PR 2: a logo's background, content and shape, measured after the matte. */
export interface LogoFacts {
  background:
    | { kind: "solid"; hex: string }
    | { kind: "transparent" }
    | { kind: "complex"; border: string };
  content: { tone: "light" | "dark" | "mixed"; color: string };
  aspect: number;
  width: number;
  height: number;
  /** wide: aspect >= 2.5; square: aspect <= 1.3. */
  shape: "wide" | "square" | "regular";
  /** Longest side under 200 px, or a wide wordmark under 88 px tall (44 px on 2x screens). */
  lowResolution: boolean;
}

/** E57 PR 2: the cleaned logo as a PNG of at most 512 px (base64) and its sha256, for vision. */
export async function logoVisionPng(cleaned: Buffer): Promise<{ data: string; hash: string }> {
  const png = await sharp(cleaned)
    .resize(512, 512, { fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer();
  return { data: png.toString("base64"), hash: createHash("sha256").update(png).digest("hex") };
}

export const LOGO_LOW_RESOLUTION_WARNING =
  "A logo é pequena e pode aparecer pouco nítida. Se tiver uma versão maior, prefira ela.";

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
    const upright = sharp(input, metadataOptions).rotate().resize({
      width: IMAGE_LIMITS.maxSide,
      height: IMAGE_LIMITS.maxSide,
      fit: "inside",
      withoutEnlargement: true,
    });
    const ready =
      options?.adjust && options.kind !== "logo"
        ? sharp(await adjustPhoto(await upright.png({ compressionLevel: 1 }).toBuffer()))
        : upright;
    ({ data, info } = await ready.webp({ quality: 82 }).toBuffer({ resolveWithObject: true }));
  } catch {
    throw new ImageRejected("Não foi possível preparar essa foto. Tente outra.");
  }

  let width = info.width;
  let height = info.height;
  let logoBackgroundRemoved = false;
  let logo: LogoFacts | undefined;
  if (options?.kind === "logo") {
    const transparent = await hasTransparentBorder(data);
    const border = transparent ? null : await meanBorderColor(data);
    const matte = await matteUniformLogoBackground(data);
    data = matte.data;
    width = matte.width;
    height = matte.height;
    logoBackgroundRemoved = matte.removed;
    logo = await logoFacts(data, width, height, {
      transparent,
      solid: matte.removed ? (matte.corner ?? null) : null,
      border,
    });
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
    ...(logo ? { logo } : {}),
    ...(options?.kind === "logo"
      ? {}
      : await photoFrameOrNone(data).then((frame) => (frame ? { frame } : {}))),
  };
}

interface MatteResult {
  data: Buffer;
  width: number;
  height: number;
  removed: boolean;
  /** The removed background color (the median corner), when one was removed. */
  corner?: string;
}

const toHex = (r: number, g: number, b: number) =>
  `#${[r, g, b]
    .map((channel) =>
      Math.max(0, Math.min(255, Math.round(channel)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .toUpperCase()}`;

/** Border pixels of a raw image, as offsets. */
function borderOffsets(width: number, height: number, channels: number): number[] {
  const offsets: number[] = [];
  for (let x = 0; x < width; x++) {
    offsets.push(x * channels, ((height - 1) * width + x) * channels);
  }
  for (let y = 1; y < height - 1; y++) {
    offsets.push(y * width * channels, (y * width + width - 1) * channels);
  }
  return offsets;
}

/** The source has alpha and at least 60% of its border is (almost) see-through. */
async function hasTransparentBorder(data: Buffer): Promise<boolean> {
  const { data: pixels, info } = await sharp(data)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const offsets = borderOffsets(info.width, info.height, info.channels);
  const clear = offsets.filter((offset) => (pixels[offset + 3] ?? 255) < 16).length;
  return offsets.length > 0 && clear / offsets.length >= 0.6;
}

async function meanBorderColor(data: Buffer): Promise<string> {
  const { data: pixels, info } = await sharp(data)
    .flatten({ background: "#FFFFFF" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const offsets = borderOffsets(info.width, info.height, info.channels);
  const sum = [0, 0, 0];
  for (const offset of offsets) {
    for (const c of [0, 1, 2]) sum[c] = (sum[c] ?? 0) + (pixels[offset + c] ?? 0);
  }
  const n = Math.max(1, offsets.length);
  return toHex((sum[0] ?? 0) / n, (sum[1] ?? 0) / n, (sum[2] ?? 0) / n);
}

/** E57 PR 2: the facts of a logo already matted; see LogoFacts. */
async function logoFacts(
  data: Buffer,
  width: number,
  height: number,
  source: { transparent: boolean; solid: string | null; border: string | null },
): Promise<LogoFacts> {
  const { data: pixels, info } = await sharp(data)
    .ensureAlpha()
    .resize(128, 128, { fit: "inside", withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
  let opaque = 0;
  let luminanceTotal = 0;
  for (let i = 0; i < pixels.length; i += info.channels) {
    if ((pixels[i + 3] ?? 0) < 128) continue;
    const r = pixels[i] ?? 0;
    const g = pixels[i + 1] ?? 0;
    const b = pixels[i + 2] ?? 0;
    opaque++;
    luminanceTotal += luminance(toHex(r, g, b));
    const key = [r, g, b].map((channel) => Math.min(255, Math.round(channel / 32) * 32)).join(",");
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
  const main = [...buckets.values()].sort((a, b) => b.count - a.count)[0];
  const color = main
    ? toHex(main.r / main.count, main.g / main.count, main.b / main.count)
    : "#000000";
  const meanLuminance = opaque > 0 ? luminanceTotal / opaque : 0.5;
  const tone =
    opaque === 0
      ? "mixed"
      : meanLuminance < 0.35
        ? "dark"
        : meanLuminance > 0.6
          ? "light"
          : "mixed";
  const safeHeight = Math.max(1, height);
  const aspect = Math.max(1, width) / safeHeight;
  const shape = aspect >= 2.5 ? "wide" : aspect <= 1.3 ? "square" : "regular";
  const background: LogoFacts["background"] = source.transparent
    ? { kind: "transparent" }
    : source.solid
      ? { kind: "solid", hex: source.solid }
      : { kind: "complex", border: source.border ?? "#FFFFFF" };
  return {
    background,
    content: { tone, color },
    aspect: Math.round(aspect * 100) / 100,
    width,
    height,
    shape,
    lowResolution: Math.max(width, height) < 200 || (shape === "wide" && height < 88),
  };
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
    return {
      data: matte,
      width,
      height,
      removed: true,
      corner: toHex(...(medianCorner as [number, number, number])),
    };
  }

  const matte = await sharp(rgba, { raw: { width, height, channels } })
    .extract({ left, top, width: cropWidth, height: cropHeight })
    .webp({ quality: 92 })
    .toBuffer();
  return {
    data: matte,
    width: cropWidth,
    height: cropHeight,
    removed: true,
    corner: toHex(...(medianCorner as [number, number, number])),
  };
}
