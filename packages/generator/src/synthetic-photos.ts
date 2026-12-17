import sharp from "sharp";

// E58 PR 3: six synthetic "photos" for tests, the reviewer's browser checks and the contact
// sheets: drawn here, so no client photo and no downloaded image is ever needed. Each one has
// texture (noise) so it is never "blurry", and a clear subject where the name says so.

export type SyntheticPhotoName =
  | "bright-wide"
  | "dark-wide"
  | "busy-wide"
  | "square-subject"
  | "subject-left"
  | "portrait";

interface Spec {
  width: number;
  height: number;
  background: [string, string];
  /** The subject: a circle at (cx, cy) in percent, radius in percent of the short side. */
  subject?: { cx: number; cy: number; r: number; color: string };
  stripes?: boolean;
}

const specs: Record<SyntheticPhotoName, Spec> = {
  "bright-wide": {
    width: 1800,
    height: 1100,
    background: ["#FFF8E7", "#F2E3C6"],
    subject: { cx: 68, cy: 40, r: 22, color: "#E8B04A" },
  },
  "dark-wide": {
    width: 1800,
    height: 1000,
    background: ["#14171C", "#2B2F36"],
    subject: { cx: 50, cy: 45, r: 20, color: "#C9503C" },
  },
  "busy-wide": {
    width: 1600,
    height: 1000,
    background: ["#2F6E5B", "#F1D27A"],
    stripes: true,
  },
  "square-subject": {
    width: 1400,
    height: 1400,
    background: ["#D9E4EC", "#7FA3BC"],
    subject: { cx: 55, cy: 35, r: 24, color: "#1E3A5F" },
  },
  "subject-left": {
    width: 2000,
    height: 1200,
    background: ["#EEE9F3", "#B9A7CC"],
    subject: { cx: 18, cy: 30, r: 18, color: "#B0222E" },
  },
  portrait: {
    width: 1000,
    height: 1500,
    background: ["#F4EFE6", "#C8B89D"],
    subject: { cx: 50, cy: 40, r: 30, color: "#3E2C23" },
  },
};

export const SYNTHETIC_PHOTOS = Object.keys(specs) as SyntheticPhotoName[];

function svgOf(spec: Spec): string {
  const { width, height } = spec;
  const short = Math.min(width, height);
  const stripes = spec.stripes
    ? Array.from({ length: 18 }, (_, i) => {
        const x = (i * width) / 18;
        const color = i % 3 === 0 ? "#0B1F18" : i % 3 === 1 ? "#FFFDF5" : "#C4552D";
        return `<rect x="${x}" y="0" width="${width / 36}" height="${height}" fill="${color}" transform="rotate(12 ${x} ${height / 2})"/>`;
      }).join("")
    : "";
  const subject = spec.subject
    ? `<circle cx="${(spec.subject.cx * width) / 100}" cy="${(spec.subject.cy * height) / 100}" r="${(spec.subject.r * short) / 100}" fill="${spec.subject.color}"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${spec.background[0]}"/><stop offset="1" stop-color="${spec.background[1]}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>${stripes}${subject}</svg>`;
}

/** One synthetic photo as JPEG bytes, with light noise so it reads as sharp. */
export async function syntheticPhoto(name: SyntheticPhotoName): Promise<Buffer> {
  const spec = specs[name];
  const base = await sharp(Buffer.from(svgOf(spec)))
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { data, info } = base;
  for (let i = 0; i < data.length; i++) {
    if (info.channels === 4 && i % 4 === 3) continue;
    const noise = ((i * 7919) % 23) - 11;
    data[i] = Math.max(0, Math.min(255, (data[i] ?? 0) + noise));
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
    .removeAlpha()
    .jpeg({ quality: 88 })
    .toBuffer();
}
