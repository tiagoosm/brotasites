// Where the notebook's screen is in the plate (1152 x 2048), printed by scripts/notebook/compor.py,
// and how the hand that films moves. Text and plate share both, so they stay glued.
export const PLACA = { width: 1152, height: 2048 };
export const TELA = { width: 1200, height: 750 };
const CANTOS: readonly [number, number][] = [
  [36.0, 569.4],
  [988.4, 578.4],
  [1063.1, 1141.2],
  [71.8, 1205.6],
];

// Projective map from the site's own pixels to the plate, as a CSS matrix (Heckbert's square to quad).
const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = CANTOS;
const [dx1, dx2, sx] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3];
const [dy1, dy2, sy] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3];
const det = dx1 * dy2 - dx2 * dy1;
const g = (sx * dy2 - dx2 * sy) / det;
const h = (dx1 * sy - sx * dy1) / det;
const { width: w, height: k } = TELA;
export const NO_PLANO_DA_TELA = `matrix3d(${[
  (x1 - x0 + g * x1) / w,
  (y1 - y0 + g * y1) / w,
  0,
  g / w,
  (x3 - x0 + h * x3) / k,
  (y3 - y0 + h * y3) / k,
  0,
  h / k,
  0,
  0,
  1,
  0,
  x0,
  y0,
  0,
  1,
].join(",")})`;

// Handheld, elbows on the table: slow drift, a little breathing, a slow push in.
export const camera = (t: number): string => {
  const s = (hz: number, fase: number) => Math.sin(t * hz * Math.PI * 2 + fase);
  const x = 3.6 * s(0.11, 0.4) + 1.9 * s(0.27, 2.1) + 0.7 * s(0.83, 1.2);
  const y = 4.2 * s(0.09, 1.9) + 2.2 * s(0.24, 0.3) + 0.8 * s(0.71, 2.6);
  const r = 0.09 * s(0.07, 0.9) + 0.05 * s(0.21, 2.4);
  const zoom = 0.966 + 0.012 * Math.min(1, t / 28);
  return `translate(${x - 6}px, ${y - 24}px) rotate(${r}deg) scale(${zoom})`;
};
