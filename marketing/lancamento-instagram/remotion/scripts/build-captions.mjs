// Builds the word-by-word captions of BrotaReelAcao (no audio: timings follow the scene rhythm)
// and writes them twice: src/captions/legenda-acao.json (Caption[] from @remotion/captions)
// and ../legenda-acao.srt (one cue per caption page). Run: node scripts/build-captions.mjs
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { serializeSrt } = require("@remotion/captions");

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Each page: [startMs, endMs, text, proof]. Every sentence comes from ../legenda.srt or the
// step names, all listed in ../provas.md.
const pages = [
  [250, 2900, "5 passos e seu site pronto.", "P01"],
  [3000, 5300, "Você responde um passo por tela.", "P11"],
  [5400, 7700, "Marca e sensação.", "P04"],
  [7800, 10100, "Páginas.", "P04"],
  [10200, 12500, "Conteúdo.", "P04"],
  [12600, 14900, "Contato.", "P04"],
  [15000, 17900, "Depois, escolhe entre 3 visuais.", "P02"],
  [18000, 19450, "As cores que você escolheu", "P06"],
  [19500, 20950, "ficam exatas nas 3.", "P06"],
  [21000, 22550, "No celular, seu cliente chama", "P07, P19"],
  [22600, 23950, "no WhatsApp com um toque.", "P07, P19"],
  [24000, 25350, "Criar é grátis.", "P03"],
  [25400, 26950, "Você só paga para publicar.", "P03"],
  [27000, 29350, "Crie o seu grátis.", "P03"],
  [29400, 31800, "Link na bio.", "P03"],
];

const captions = [];
const lines = [];
for (const [startMs, endMs, text] of pages) {
  const words = text.split(" ");
  // Words share the page by length, with a floor so short words still read.
  const weights = words.map((w) => Math.max(3, w.length) + 2);
  const total = weights.reduce((a, b) => a + b, 0);
  // Words come in over the first 70% of the page; the last word holds to the end.
  const span = (endMs - startMs) * 0.7;
  let cursor = startMs;
  const line = [];
  words.forEach((word, i) => {
    const wordStart = Math.round(cursor);
    cursor += (weights[i] / total) * span;
    const isLast = i === words.length - 1;
    const wordEnd = isLast ? endMs : Math.round(cursor);
    const caption = {
      text: i === 0 ? word : ` ${word}`,
      startMs: wordStart,
      endMs: wordEnd,
      timestampMs: Math.round((wordStart + wordEnd) / 2),
      confidence: null,
      ...(isLast ? { pageBreakAfter: true } : {}),
    };
    captions.push(caption);
    line.push(caption);
  });
  lines.push(line);
}

writeFileSync(
  join(root, "src/captions/legenda-acao.json"),
  JSON.stringify(captions, null, 2) + "\n",
);
writeFileSync(
  join(root, "../legenda-acao.srt"),
  serializeSrt({ lines }) + "\n",
);
console.log(`${captions.length} words, ${lines.length} pages`);
