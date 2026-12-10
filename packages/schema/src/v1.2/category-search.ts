import { type CategoryInfo, categories } from "./taxonomy.js";

// E56: the category search of step 1 and of the "Não achei o meu" fallback. Accents, case and
// punctuation do not matter; a word matches whole, by its start while typing, or with a small
// typo. A category is a result only when every meaningful word of the query matches its label
// or a synonym. Pure and synchronous: the form runs it on every key.

/** Lowercase, no accents, words split by single spaces. */
export function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Words that say nothing about the trade.
const STOP_WORDS = new Set([
  "a",
  "o",
  "as",
  "os",
  "de",
  "da",
  "do",
  "das",
  "dos",
  "e",
  "em",
  "no",
  "na",
  "nos",
  "nas",
  "para",
  "pra",
  "por",
  "com",
  "um",
  "uma",
  "meu",
  "minha",
  "sou",
  "eu",
  "faco",
  "trabalho",
  "tenho",
  "negocio",
  "loja",
  "servico",
  "servicos",
  // Kinds of place, not trades ("studio de crossfit" is crossfit, not a tattoo studio).
  "studio",
  "estudio",
  "espaco",
  "centro",
]);

/** Damerau-Levenshtein distance (adjacent swaps count as one), stopping early past `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = [];
  for (let i = 0; i <= a.length; i++) rows.push([i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) (rows[0] as number[])[j] = j;
  for (let i = 1; i <= a.length; i++) {
    const row = rows[i] as number[];
    const prev = rows[i - 1] as number[];
    let best = Number.POSITIVE_INFINITY;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(
        (prev[j] as number) + 1,
        (row[j - 1] as number) + 1,
        (prev[j - 1] as number) + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, ((rows[i - 2] as number[])[j - 2] as number) + 1);
      }
      row[j] = value;
      best = Math.min(best, value);
    }
    if (best > max) return max + 1;
  }
  return (rows[a.length] as number[])[b.length] as number;
}

function allowedTypos(word: string): number {
  if (word.length >= 8) return 2;
  if (word.length >= 4) return 1;
  return 0;
}

/** How well one query word matches one name word: 3 whole, 2 start, 1 typo, 0 not at all. */
function wordScore(query: string, word: string, last: boolean): number {
  if (query === word) return 3;
  if (last && query.length >= 2 && word.startsWith(query)) return 2;
  const typos = allowedTypos(word);
  if (typos > 0 && distance(query, word, typos) <= typos) return 1;
  return 0;
}

interface Indexed {
  category: CategoryInfo;
  /** The label's words, then each synonym's words; the joined forms catch "jiujitsu". */
  names: { words: string[]; label: boolean }[];
}

const index: Indexed[] = categories.map((category) => ({
  category,
  names: [category.label, ...category.synonyms].map((name, position) => {
    const words = normalizeSearch(name).split(" ").filter(Boolean);
    return { words: [...words, words.join("")], label: position === 0 };
  }),
}));

const meaningful = (text: string) =>
  normalizeSearch(text)
    .split(" ")
    .filter((word) => word && !STOP_WORDS.has(word));

/**
 * The best score of the query words against one name: every query word must match some word
 * of the name; null when one does not.
 */
function nameScore(queryWords: string[], words: string[], partialLast: boolean): number | null {
  let total = 0;
  for (const [position, query] of queryWords.entries()) {
    const last = partialLast && position === queryWords.length - 1;
    const best = Math.max(0, ...words.map((word) => wordScore(query, word, last)));
    if (best === 0) return null;
    total += best;
  }
  return total;
}

function score(queryWords: string[], entry: Indexed, partialLast: boolean): number | null {
  let best: number | null = null;
  for (const name of entry.names) {
    const value = nameScore(queryWords, name.words, partialLast);
    if (value === null) continue;
    // A label hit ranks above the same hit on a synonym.
    const ranked = value * 2 + (name.label ? 1 : 0);
    if (best === null || ranked > best) best = ranked;
  }
  return best;
}

/** The categories that match what the person typed, best first. */
export function searchCategories(query: string, options: { limit?: number } = {}): CategoryInfo[] {
  const words = meaningful(query);
  if (words.length === 0) return [];
  const limit = options.limit ?? 12;
  return index
    .map((entry) => ({ entry, value: score(words, entry, true) }))
    .filter((hit): hit is { entry: Indexed; value: number } => hit.value !== null)
    .sort(
      (a, b) =>
        b.value - a.value ||
        a.entry.category.label.length - b.entry.category.label.length ||
        a.entry.category.label.localeCompare(b.entry.category.label, "pt-BR"),
    )
    .slice(0, limit)
    .map((hit) => hit.entry.category);
}

/**
 * The category a free description most likely means (the reclassification of old "outro"
 * drafts, and the fallback when the AI does not answer). Tries every run of up to three
 * consecutive words and keeps the strongest whole-word match; undefined when nothing matches.
 */
export function bestCategoryFor(text: string): CategoryInfo | undefined {
  const words = meaningful(text);
  let best: { category: CategoryInfo; value: number } | undefined;
  for (let size = Math.min(3, words.length); size >= 1; size--) {
    for (let start = 0; start + size <= words.length; start++) {
      const run = words.slice(start, start + size);
      for (const entry of index) {
        const value = score(run, entry, false);
        // Short runs must match well: one typo-only word is not enough.
        if (value === null || value < size * 4) continue;
        const weighted = value * size;
        if (!best || weighted > best.value) best = { category: entry.category, value: weighted };
      }
    }
  }
  return best?.category;
}
