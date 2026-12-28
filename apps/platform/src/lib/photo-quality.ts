// E64: what could be better in a photo, measured in the browser before it is sent. A hint, never a
// refusal: the client may have only that one. The server measures again (docs/security.md).

export type PhotoIssue = "small" | "blurry" | "dark" | "bright";

export const photoIssueText: Record<PhotoIssue, string> = {
  small: "Foto pequena: no site ela perde nitidez. Se tiver a original do celular, envie essa.",
  blurry: "Parece tremida ou fora de foco. Limpe a lente, apoie o celular e tire outra.",
  dark: "Ficou escura. Tire outra perto de uma janela ou na porta, de dia.",
  bright: "Ficou clara demais. Tire outra sem o sol ou a lâmpada de frente.",
};

export const QUALITY_LIMITS = {
  /** Long side of the original, in pixels. */
  side: 800,
  dark: 55,
  bright: 225,
  /** Edge strength over the photo's own contrast at SAMPLE px: sharp photos score 0.14 or more. */
  sharp: 0.006,
} as const;
/** Long side of the copy measured. */
export const SAMPLE = 512;

/** The most useful thing to fix in a photo, or null. `rgba` are the pixels of the small copy. */
export function photoIssue(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
  originalSide: number,
): PhotoIssue | null {
  const luma = new Float32Array(width * height);
  let sum = 0;
  for (let i = 0; i < luma.length; i++) {
    const at = i * 4;
    const value =
      0.299 * (rgba[at] ?? 0) + 0.587 * (rgba[at + 1] ?? 0) + 0.114 * (rgba[at + 2] ?? 0);
    luma[i] = value;
    sum += value;
  }
  const mean = sum / Math.max(1, luma.length);
  if (mean < QUALITY_LIMITS.dark) return "dark";
  if (mean > QUALITY_LIMITS.bright) return "bright";
  if (originalSide < QUALITY_LIMITS.side) return "small";
  let variance = 0;
  for (const value of luma) variance += (value - mean) ** 2;
  variance /= Math.max(1, luma.length);
  // A plain wall has no edges to judge by.
  if (variance < 100) return null;
  let edges = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const laplacian =
        4 * (luma[i] ?? 0) -
        (luma[i - 1] ?? 0) -
        (luma[i + 1] ?? 0) -
        (luma[i - width] ?? 0) -
        (luma[i + width] ?? 0);
      edges += laplacian ** 2;
      count++;
    }
  return edges / Math.max(1, count) / variance < QUALITY_LIMITS.sharp ? "blurry" : null;
}
