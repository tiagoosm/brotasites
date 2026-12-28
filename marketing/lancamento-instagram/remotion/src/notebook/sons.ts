// The same pushes on the trackpad as scripts/notebook/gravar-site.cjs, and its one click.
const EMPURROES = [
  3.3, 4.0, 4.8, 5.7, 6.6, 7.5, 8.6, 9.5, 10.4, 11.6, 12.4, 13.6, 14.3, 15.6,
  16.4, 17.3, 18.2, 19.1, 19.9, 20.7, 21.6, 22.8, 23.6, 24.4, 25.2, 28.0, 28.6,
  29.3, 30.0,
];
export const CLIQUE_EM = 26.9;

const DEDOS = ["dedo", "deslize", "toque"];
export const SONS = [
  // A finger is never the same twice: file, level and pitch change with each push.
  ...EMPURROES.map((em, i) => ({
    em: em - 0.03,
    arquivo: DEDOS[(i * 2 + (i % 5)) % 3],
    volume: 0.3 + 0.16 * Math.abs(Math.sin(i * 2.3)),
    tom: 0.9 + 0.16 * Math.abs(Math.sin(i * 1.7)),
  })),
  { em: CLIQUE_EM, arquivo: "clique", volume: 0.75, tom: 0.92 },
];
