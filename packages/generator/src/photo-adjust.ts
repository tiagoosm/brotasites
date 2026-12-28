import sharp from "sharp";

// E64: the light and color of a photo taken on a phone, corrected without touching what is in
// it. One curve for the whole photo, computed from its own levels: nothing is painted, removed
// nor invented, and a photo already well exposed comes back untouched. The limits are low on
// purpose: a bar at night stays at night, and a red wall stays red. The original file stays in
// the private bucket.

export const ADJUST_LIMITS = {
  /** The darkest 1% may go down at most this much, the brightest 1% up from no less than that. */
  black: 24,
  white: 210,
  /** A photo with a median under `dark` is lifted towards it, never with more than this curve. */
  dark: 100,
  minGamma: 0.7,
  /** How much a channel may change to undo a color cast. */
  cast: 0.08,
} as const;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export async function adjustPhoto(input: Buffer): Promise<Buffer> {
  const { data: sample, info } = await sharp(input)
    .resize(256, 256, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#FFFFFF" })
    .toColourspace("srgb")
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const counts = new Array<number>(256).fill(0);
  // Pixels that should be grey: not dark, not burnt, almost without color. They tell the cast.
  const grey = [0, 0, 0];
  let greys = 0;
  let total = 0;
  for (let i = 0; i < sample.length; i += info.channels) {
    const r = sample[i] ?? 0;
    const g = sample[i + 1] ?? 0;
    const b = sample[i + 2] ?? 0;
    const luma = Math.round((r * 299 + g * 587 + b * 114) / 1000);
    counts[luma] = (counts[luma] ?? 0) + 1;
    total++;
    if (luma > 90 && luma < 245 && Math.max(r, g, b) - Math.min(r, g, b) < luma * 0.22) {
      grey[0] = (grey[0] ?? 0) + r;
      grey[1] = (grey[1] ?? 0) + g;
      grey[2] = (grey[2] ?? 0) + b;
      greys++;
    }
  }
  const at = (share: number) => {
    let seen = 0;
    for (let level = 0; level < 256; level++) {
      seen += counts[level] ?? 0;
      if (seen >= total * share) return level;
    }
    return 255;
  };
  const low = Math.min(at(0.01), ADJUST_LIMITS.black);
  const high = Math.max(at(0.99), ADJUST_LIMITS.white);
  const middle = clamp((at(0.5) - low) / (high - low), 0.01, 0.99);
  const target = ADJUST_LIMITS.dark / 255;
  const gamma =
    middle < target ? clamp(Math.log(target) / Math.log(middle), ADJUST_LIMITS.minGamma, 1) : 1;
  const mean = grey.map((sum) => sum / Math.max(1, greys));
  const average = mean.reduce((sum, value) => sum + value, 0) / 3;
  const gains = mean.map((value) =>
    greys > total * 0.05
      ? clamp(average / Math.max(1, value), 1 - ADJUST_LIMITS.cast, 1 + ADJUST_LIMITS.cast)
      : 1,
  );
  const small =
    low < 8 && high > 235 && gamma > 0.95 && gains.every((gain) => Math.abs(gain - 1) < 0.02);
  if (small) return input;

  const curves = gains.map((gain) =>
    Uint8Array.from({ length: 256 }, (_, value) =>
      Math.round(clamp(255 * clamp((value - low) / (high - low), 0, 1) ** gamma * gain, 0, 255)),
    ),
  );
  const { data, info: full } = await sharp(input)
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });
  const colors = Math.min(3, full.channels);
  // A grey photo has one channel (two with transparency): one curve, no cast to undo.
  for (let i = 0; i < data.length; i += full.channels)
    for (let c = 0; c < (colors < 3 ? 1 : 3); c++) {
      const curve = curves[c];
      if (curve) data[i + c] = curve[data[i + c] ?? 0] ?? 0;
    }
  return sharp(data, {
    raw: { width: full.width, height: full.height, channels: full.channels },
  })
    .png({ compressionLevel: 1 })
    .toBuffer();
}
