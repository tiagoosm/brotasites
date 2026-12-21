// Builds the word-by-word captions of BrotaReelAcao from the transcript of the owner's voice
// (scripts/voz-captions.raw.json, made by scripts/transcribe-voz.mjs) and writes them twice:
// src/captions/legenda-acao.json (Caption[] from @remotion/captions) and ../legenda-acao.srt
// (one cue per caption page). Run: node scripts/build-captions.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { serializeSrt } = require("@remotion/captions");

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tokens = JSON.parse(readFileSync(join(root, "scripts/voz-captions.raw.json"), "utf8"));

// Whisper gives word pieces: a piece with a leading space starts a word, punctuation closes it.
const words = [];
for (const t of tokens) {
  const text = t.text;
  if (/^[.,!?]$/.test(text.trim())) {
    words[words.length - 1].text += text.trim();
  } else if (text.startsWith(" ") || words.length === 0) {
    words.push({ text: text.trim(), startMs: t.startMs, endMs: t.endMs });
  } else {
    const w = words[words.length - 1];
    w.text += text;
    w.endMs = t.endMs;
  }
}

// Only spellings Whisper cannot know. The words themselves are what was said.
const fixes = [
  [/^Brotasites?([.,]?)$/, "BrotaSites$1"],
  [/^cinco$/, "5"],
  [/^três$/, "3"],
  [/!$/, "."],
];
for (const w of words) {
  for (const [from, to] of fixes) w.text = w.text.replace(from, to);
}

// Pages, split by hand along the voice's pauses so no phrase is cut in an odd place
// (at most one sentence and two lines each). The check below makes sure that, put together,
// they are the transcript word for word.
const PAGE_TEXTS = [
  "Você já conhece o BrotaSites,",
  "uma plataforma onde você está",
  "a apenas 5 passos",
  "de ter seu próprio site.",
  "É muito simples,",
  "você preenche o formulário",
  "com as informações do seu negócio,",
  "a identidade da sua marca,",
  "as páginas que desejam,",
  "os conteúdos",
  "e as formas de contato",
  "para os seus clientes.",
  "E pronto.",
  "O BrotaSites gera 3 propostas",
  "diferentes de sites,",
  "para você escolher aquela",
  "que mais combina com o seu negócio.",
  "E o melhor,",
  "seus clientes terão acesso direto",
  "ao seu contato",
  "apenas a um toque de distância.",
  "Criar seu site é grátis,",
  "você só paga na hora de publicar.",
  "Acesse agora o link na bio",
  "e comece a criar seus sites",
  "com o BrotaSites.",
];
if (PAGE_TEXTS.join(" ") !== words.map((w) => w.text).join(" ")) {
  throw new Error(`The pages do not match the transcript:\n${words.map((w) => w.text).join(" ")}`);
}
const pages = [];
let cursor = 0;
for (const text of PAGE_TEXTS) {
  const count = text.split(" ").length;
  pages.push(words.slice(cursor, cursor + count));
  cursor += count;
}

const captions = [];
const lines = [];
pages.forEach((page, p) => {
  const next = pages[p + 1]?.[0];
  const line = page.map((w, i) => {
    const isLast = i === page.length - 1;
    // The last word holds until the next page starts, so the screen is not left empty.
    const endMs = isLast ? (next ? next.startMs : w.endMs + 600) : w.endMs;
    const caption = {
      text: i === 0 ? w.text : ` ${w.text}`,
      startMs: w.startMs,
      endMs,
      timestampMs: Math.round((w.startMs + endMs) / 2),
      confidence: null,
      ...(isLast ? { pageBreakAfter: true } : {}),
    };
    captions.push(caption);
    return caption;
  });
  lines.push(line);
});

writeFileSync(join(root, "src/captions/legenda-acao.json"), JSON.stringify(captions, null, 2) + "\n");
writeFileSync(join(root, "../legenda-acao.srt"), serializeSrt({ lines }) + "\n");
console.log(`${captions.length} words, ${lines.length} pages`);
console.log(lines.map((l) => l.map((c) => c.text).join("")).join("\n"));
