import CAMERA from "./camera.json";

// Where the notebook's screen is in the scene (1152 x 2048), as scripts/notebook/compor.py finds it.
export const TELA = { width: 1200, height: 750 };
const CANTOS: readonly [number, number][] = [
  [36.1, 569.3],
  [987.9, 578.3],
  [1062.6, 1140.7],
  [71.8, 1205.2],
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

// The camera of every frame, from the scene to the picture, written by scripts/notebook/compor.py.
export const cameraEm = (quadro: number): string =>
  `matrix(${CAMERA[Math.min(quadro, CAMERA.length - 1)].join(",")})`;
