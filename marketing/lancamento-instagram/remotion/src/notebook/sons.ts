// The same pushes on the trackpad as scripts/notebook/gravar-site.cjs, and its one click.
const EMPURROES = [
  3.2, 3.9, 4.7, 6.3, 7.0, 7.9, 8.5, 9.2, 10.4, 11.0, 12.5, 13.1, 13.8, 15.4,
  16.1, 16.8, 17.5, 18.2, 19.6, 20.2, 20.8, 23.7, 24.3, 24.9, 25.5,
];
export const CLIQUE_EM = 22.2;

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
