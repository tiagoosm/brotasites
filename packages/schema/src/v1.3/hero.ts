import { foldText } from "../v1.2/form.js";
import { categoryInfo } from "../v1.2/taxonomy.js";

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

// E58 PR 2, the name hero (docs/schema-1.3.md, "Name hero"): `design.heroText: "name"`. The
// hero holds the business name exactly as typed, one line made only of the client's facts and
// the main button. The line is built here, by code; the AI never writes it.

export const NAME_HERO_LIMITS = { items: 3, itemWords: 4, chars: 48 } as const;

export type NameHeroIssue = "title" | "items" | "item-words" | "chars" | "foreign-word" | "shape";

/** Messages shown when the schema rejects a name hero (pt-BR). */
export const nameHeroIssueMessages: Record<NameHeroIssue, string> = {
  title: "O título do topo deve ser o nome do negócio, como foi escrito.",
  items: `A linha do topo passa de ${NAME_HERO_LIMITS.items} itens.`,
  "item-words": `Um item da linha do topo passa de ${NAME_HERO_LIMITS.itemWords} palavras.`,
  chars: `A linha do topo passa de ${NAME_HERO_LIMITS.chars} caracteres.`,
  "foreign-word": "A linha do topo tem palavras que não vieram das respostas.",
  shape: "A linha do topo deve listar os serviços ou dizer o tipo de negócio.",
};

/** What the line may be made of: the services' names and the category label. */
export interface NameHeroSources {
  services: readonly string[];
  categoryLabel?: string;
}

const collapse = (text: string) => text.trim().replace(/\s+/g, " ");
const length = (text: string) => [...text].length;
const fold = (text: string) => foldText(text).toLowerCase();

/**
 * "A", "A e B", "A, B e C". When a service already has "e" in its name ("Coloração e mechas"),
 * commas only, so the line never reads "Coloração e mechas e Escova".
 */
function joinItems(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.some((item) => /\se\s/i.test(item))) return items.join(", ");
  return `${items.slice(0, -1).join(", ")} e ${items.at(-1)}`;
}

const usableServices = (services: readonly string[]) =>
  services.map(collapse).filter((item) => item && words(item).length <= NAME_HERO_LIMITS.itemWords);

const labelLine = (label: string | undefined) => {
  // Only the first letter: the label reads mid-sentence, and a place or an acronym keeps its capitals.
  const collapsed = collapse(label ?? "");
  const line = collapsed.charAt(0).toLocaleLowerCase("pt-BR") + collapsed.slice(1);
  return line && length(line) <= NAME_HERO_LIMITS.chars ? line : undefined;
};

/**
 * The hero's line: up to 3 services as typed, in form order ("A, B e C"); a service over 4 words
 * is skipped and items are dropped from the end until the line fits 48 characters. Without a
 * usable service, the category label in lowercase; without one, nothing.
 */
export function heroDescription(sources: NameHeroSources): string | undefined {
  let items = usableServices(sources.services).slice(0, NAME_HERO_LIMITS.items);
  while (items.length > 0 && length(joinItems(items)) > NAME_HERO_LIMITS.chars) {
    items = items.slice(0, -1);
  }
  return items.length > 0 ? joinItems(items) : labelLine(sources.categoryLabel);
}

/** Every line the answers allow: each ordered choice of up to 3 services, and the label. */
function allowedLines(sources: NameHeroSources): Set<string> {
  const services = usableServices(sources.services);
  const lines = new Set<string>();
  const walk = (start: number, picked: string[]) => {
    if (picked.length > 0) {
      const line = joinItems(picked);
      if (length(line) <= NAME_HERO_LIMITS.chars) lines.add(line);
    }
    if (picked.length === NAME_HERO_LIMITS.items) return;
    for (let index = start; index < services.length; index++) {
      walk(index + 1, [...picked, services[index] as string]);
    }
  };
  walk(0, []);
  const label = labelLine(sources.categoryLabel);
  if (label) lines.add(label);
  return lines;
}

/**
 * Why a line is not one the answers allow, empty when it is. The line must be services' names
 * as typed, joined by commas and "e", or the category label; no other word.
 */
export function heroDescriptionIssues(
  description: string,
  sources: NameHeroSources,
): NameHeroIssue[] {
  const line = collapse(description);
  if (!line || allowedLines(sources).has(line)) return [];
  const issues: NameHeroIssue[] = [];
  const allowed = new Set(
    [...sources.services, sources.categoryLabel ?? ""].flatMap((text) => words(fold(text))),
  );
  allowed.add("e");
  if (words(fold(line).replace(/,/g, " ")).some((word) => !allowed.has(word))) {
    issues.push("foreign-word");
  }
  const items = line.split(/,\s*|\s+e\s+/).filter(Boolean);
  if (items.length > NAME_HERO_LIMITS.items) issues.push("items");
  if (items.some((item) => words(item).length > NAME_HERO_LIMITS.itemWords)) {
    issues.push("item-words");
  }
  if (length(line) > NAME_HERO_LIMITS.chars) issues.push("chars");
  return issues.length > 0 ? issues : ["shape"];
}

interface NameHeroShape {
  business: { name: string; category: string; categoryLabel?: string };
  sections: readonly { id: string; enabled?: boolean; content?: unknown }[];
}

/** The services' names (when the services section is on) and the category label. */
export function nameHeroSources(config: NameHeroShape): NameHeroSources {
  const services = config.sections.find((section) => section.id === "servicos");
  const items =
    services && services.enabled !== false
      ? ((services.content as { items?: { name?: string }[] } | undefined)?.items ?? [])
      : [];
  const categoryLabel =
    config.business.categoryLabel ?? categoryInfo(config.business.category)?.label;
  return {
    services: items.map((item) => item.name ?? "").filter(Boolean),
    ...(categoryLabel ? { categoryLabel } : {}),
  };
}

const heroOf = (config: NameHeroShape) => {
  const index = config.sections.findIndex((section) => section.id === "hero");
  const content = config.sections[index]?.content as HeroText | undefined;
  return { index, content };
};

/** Why a name hero's text is not the one the answers give, empty when it is. */
export function nameHeroIssues(config: NameHeroShape): NameHeroIssue[] {
  const { content } = heroOf(config);
  if (!content) return [];
  const issues: NameHeroIssue[] = [];
  if (content.title !== collapse(config.business.name)) issues.push("title");
  if (content.subtitle) {
    issues.push(...heroDescriptionIssues(content.subtitle, nameHeroSources(config)));
  }
  return issues;
}

/** Whether a config carries the name hero marker (schema 1.3, E58 PR 2). */
export function isNameHero(config: { design: object }): boolean {
  return (config.design as { heroText?: unknown }).heroText === "name";
}

/**
 * The config with the name hero: the marker, the business name as the title and the line from
 * the answers as the subtitle (none when the answers give none).
 */
export function withNameHero<T extends NameHeroShape & { design: object }>(config: T): T {
  const { index, content } = heroOf(config);
  const design = { ...config.design, heroText: "name" as const };
  if (index < 0 || !content) return { ...config, design };
  const { subtitle: _old, ...rest } = content;
  const subtitle = heroDescription(nameHeroSources(config));
  const sections = [...config.sections];
  sections[index] = {
    ...sections[index],
    content: { ...rest, title: collapse(config.business.name), ...(subtitle ? { subtitle } : {}) },
  } as T["sections"][number];
  return { ...config, design, sections };
}
