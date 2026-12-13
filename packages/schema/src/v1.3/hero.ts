// E57 PR 3, the compact hero (docs/schema-1.3.md, "Compact hero"): the hero is image and
// composition, with little text. These limits apply to 1.3 configs with
// `design.heroText: "compact"`, which every config built from the form carries since this PR.
// The AI writes to them, the schema enforces them, and the reviewer checks and repairs them.

export const HERO_LIMITS = { titleWords: 7, titleChars: 48, subtitleChars: 100, tags: 3 } as const;

export type HeroTextIssue = "title-words" | "title-chars" | "subtitle-chars" | "subtitle-sentences";

export interface HeroText {
  title: string;
  subtitle?: string;
}

/** Messages shown when the schema rejects a compact hero (pt-BR). */
export const heroIssueMessages: Record<HeroTextIssue, string> = {
  "title-words": `O título do topo passa de ${HERO_LIMITS.titleWords} palavras.`,
  "title-chars": `O título do topo passa de ${HERO_LIMITS.titleChars} caracteres.`,
  "subtitle-chars": `A frase do topo passa de ${HERO_LIMITS.subtitleChars} caracteres.`,
  "subtitle-sentences": "A frase do topo deve ser uma frase só.",
};

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean);

/** Abbreviations whose period does not end a sentence ("R. das Flores", "Dra. Ana"). */
const abbreviations = new Set([
  "r",
  "av",
  "dr",
  "dra",
  "sr",
  "sra",
  "srta",
  "n",
  "nº",
  "prof",
  "profa",
  "pç",
  "tv",
  "rod",
  "km",
  // Addresses: Jardim, Parque, Vila, Alameda, Edifício, Loja, Quadra, Lote, Bloco, Conjunto,
  // Estrada or Estação, Santa, Santo, Apartamento, Residencial, Condomínio, Galeria.
  "jd",
  "pq",
  "vl",
  "al",
  "ed",
  "lj",
  "qd",
  "lt",
  "bl",
  "cj",
  "conj",
  "est",
  "sta",
  "sto",
  "ap",
  "apto",
  "res",
  "cond",
  "gal",
  // People and companies.
  "profª",
  "cel",
  "cap",
  "eng",
  "arq",
  "cia",
  "ltda",
]);

/** Where the first sentence ends (the index after its final mark), or -1 when it never ends early. */
function firstSentenceEnd(text: string): number {
  const pattern = /[.!?…]+(?=\s+[\p{Lu}\p{N}])/gu;
  for (const match of text.matchAll(pattern)) {
    const before = text.slice(0, match.index);
    const word = before.split(/\s+/).at(-1) ?? "";
    // A one-letter word or a known abbreviation before the period: not a sentence end.
    // An ordinal ("1º.", "2ª.") is not one either.
    if (
      match[0] === "." &&
      (word.length <= 1 || abbreviations.has(word.toLowerCase()) || /^\d+[ºª]$/.test(word))
    )
      continue;
    return match.index + match[0].length;
  }
  return -1;
}

export function heroTextIssues(text: HeroText): HeroTextIssue[] {
  const issues: HeroTextIssue[] = [];
  const title = text.title.trim();
  if (words(title).length > HERO_LIMITS.titleWords) issues.push("title-words");
  if ([...title].length > HERO_LIMITS.titleChars) issues.push("title-chars");
  const subtitle = text.subtitle?.trim() ?? "";
  if ([...subtitle].length > HERO_LIMITS.subtitleChars) issues.push("subtitle-chars");
  if (subtitle && firstSentenceEnd(subtitle) !== -1) issues.push("subtitle-sentences");
  return issues;
}

/** Small words a shortened line must not end on. */
const connectors = new Set([
  "de",
  "da",
  "do",
  "das",
  "dos",
  "e",
  "com",
  "para",
  "a",
  "o",
  "as",
  "os",
  "em",
  "no",
  "na",
  "nos",
  "nas",
  "por",
  "ao",
  "aos",
  "à",
  "às",
  "um",
  "uma",
  "que",
  "seu",
  "sua",
]);

/** Whole words up to `maxWords` and `maxChars`, without a trailing connector or punctuation. */
function clip(text: string, maxWords: number, maxChars: number): string {
  const kept: string[] = [];
  for (const word of words(text)) {
    const next = [...kept, word].join(" ");
    if (kept.length >= maxWords || [...next].length > maxChars) break;
    kept.push(word);
  }
  // One word longer than the limit: cut it at the limit rather than return nothing.
  if (kept.length === 0) return [...text.trim()].slice(0, maxChars).join("");
  while (
    kept.length > 1 &&
    connectors.has(
      kept
        .at(-1)
        ?.toLowerCase()
        .replace(/[,;:]$/, "") ?? "",
    )
  ) {
    kept.pop();
  }
  return kept.join(" ").replace(/[\s,;:–—-]+$/u, "");
}

/** The text within the limits, deterministic; text that already passes comes back unchanged. */
export function shortenHero<T extends HeroText>(text: T): T {
  if (heroTextIssues(text).length === 0) return text;
  const title = text.title.trim();
  const nextTitle =
    words(title).length > HERO_LIMITS.titleWords || [...title].length > HERO_LIMITS.titleChars
      ? clip(title, HERO_LIMITS.titleWords, HERO_LIMITS.titleChars)
      : title;
  let subtitle = text.subtitle?.trim();
  if (subtitle) {
    const end = firstSentenceEnd(subtitle);
    if (end !== -1) subtitle = subtitle.slice(0, end).trim();
    if ([...subtitle].length > HERO_LIMITS.subtitleChars) {
      // One character kept for the closing period.
      subtitle = `${clip(subtitle, Number.POSITIVE_INFINITY, HERO_LIMITS.subtitleChars - 1).replace(/[.!?…]+$/u, "")}.`;
    }
  }
  return { ...text, title: nextTitle, ...(text.subtitle !== undefined ? { subtitle } : {}) };
}

/** Whether a config carries the compact hero marker (schema 1.3, E57 PR 3). */
export function isCompactHero(config: { design: object }): boolean {
  return (config.design as { heroText?: unknown }).heroText === "compact";
}
