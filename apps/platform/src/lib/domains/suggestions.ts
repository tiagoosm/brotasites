import { imitationWords } from "@brotasites/schema/v1.2";
import { offeredEndings } from "@/config/domains";
import type { Availability, DomainRegistrar } from "./registrar";

// Domain names to offer a client (E51 part 3): built from the business name (and what the
// client typed), then checked with the registrars, so every name offered can be registered
// now. 3 to 6 names; a premium or taken name is never offered, nor one that BrotaSites does not
// put in its own name (its brand, imitations of banks, government and brands; docs/security.md).

export const MIN_SUGGESTIONS = 3;
export const MAX_SUGGESTIONS = 6;

/** Small words left out of the short variant ("Padaria do Zé" -> "padariaze"). */
const SMALL_WORDS = new Set([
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
  "na",
  "no",
]);

function words(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " e ")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** A domain label: letters, digits and inner hyphens, 2 to 63 characters. */
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** Brand words long enough to refuse even inside a longer name (meunubank). */
const LONG_IMITATIONS = [...imitationWords].filter((word) => word.length >= 6);

export type NameProblem = "platform" | "protected";

/** Why BrotaSites does not register a name: its own brand, or an imitation, split or joined. */
export function nameProblem(label: string): NameProblem | null {
  // The river and the state are not the shop.
  const joined = label.replace(/-/g, "").replace(/amazonas/g, "");
  if (joined.includes("brotasites")) return "platform";
  const pair = [...imitationWords].some(
    (word) =>
      joined.includes(word) &&
      [...imitationWords].some((next) => next !== word && joined.includes(word + next)),
  );
  return pair ||
    label.split("-").some((word) => imitationWords.has(word)) ||
    LONG_IMITATIONS.some((word) => joined.includes(word))
    ? "protected"
    : null;
}

/** Endings people type; any other dot is part of the name ("Dr.Ana"). */
const TYPED_ENDINGS = new Set(
  "com net org br app store shop loja online site website io co me info biz dev blog".split(" "),
);

/**
 * The name in what the client typed (Postel): "Padaria do Zé", "https://www.padariadoze.com/"
 * and "padariadoze.com.br" are all "padariadoze". Null when nothing there can be a name.
 */
export function typedLabel(typed: string): string | null {
  let text = typed
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.+$/, "");
  const parts = text.split(".");
  const ending = parts.at(-1) ?? "";
  if (parts.length > 1 && TYPED_ENDINGS.has(ending)) {
    parts.pop();
    // ".com.br", ".ind.br": the short part before a country's ending goes too.
    if (ending === "br" && parts.length > 1 && (parts.at(-1) ?? "").length <= 3) parts.pop();
    text = parts.at(-1) ?? "";
  }
  const plain = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (PUNYCODE.test(plain)) return null;
  const label = LABEL.test(plain) ? plain : words(text).join("");
  return label.length >= 2 && LABEL.test(label) ? label : null;
}

/** "xn--" and the like: letters that look like others. Never registered. */
export const PUNYCODE = /^..--/;

/**
 * The candidate names, best first: what the client typed, then the business name joined, with
 * hyphens, without small words, and with the city.
 */
export function domainCandidates(input: {
  name?: string;
  city?: string;
  typed?: string;
}): string[] {
  const labels: string[] = [];
  const add = (label: string | null) => {
    if (label && label.length >= 2 && LABEL.test(label) && !nameProblem(label)) labels.push(label);
  };
  const typed = typedLabel(input.typed ?? "");
  add(typed);
  if (typed && /\s/.test(input.typed?.trim() ?? "")) add(words(input.typed ?? "").join("-"));
  const name = words(input.name ?? "");
  if (name.length) {
    const short = name.filter((word) => !SMALL_WORDS.has(word)).join("");
    add(name.join(""));
    add(short);
    add(name.join("-"));
    const city = words(input.city ?? "").join("");
    if (city) add(`${short}${city}`);
  }
  return [...new Set(labels)]
    .flatMap((label) => offeredEndings().map((ending) => `${label}${ending}`))
    .slice(0, 16);
}

/**
 * Asks the registrars about the candidates (one call per registrar). A registrar that fails, or
 * a name without one, has no answer here: never offered unchecked.
 */
export async function checkDomains(
  candidates: string[],
  registrarFor: (domain: string) => DomainRegistrar | null,
): Promise<Map<string, Availability>> {
  const groups = new Map<DomainRegistrar, string[]>();
  for (const domain of candidates) {
    const registrar = registrarFor(domain);
    if (!registrar) continue;
    const key = [...groups.keys()].find((known) => known.name === registrar.name) ?? registrar;
    groups.set(key, [...(groups.get(key) ?? []), domain]);
  }
  const answers = new Map<string, Availability>();
  await Promise.all(
    [...groups.entries()].map(async ([registrar, domains]) => {
      const checked = await registrar.check(domains).catch(() => []);
      for (const answer of checked) answers.set(answer.domain, answer);
    }),
  );
  return answers;
}

/** The names that can be registered now, in the candidates' order, at most MAX_SUGGESTIONS. */
export function availableDomains(
  candidates: string[],
  answers: Map<string, Availability>,
  maxPriceUsd = Number.POSITIVE_INFINITY,
): { domain: string }[] {
  return candidates
    .filter((domain) => canBeHad(answers.get(domain), maxPriceUsd))
    .slice(0, MAX_SUGGESTIONS)
    .map((domain) => ({ domain }));
}

/** Free, and within the price the plans cover. */
export const canBeHad = (answer: Availability | undefined, maxPriceUsd: number): boolean =>
  answer?.available === true && answer.priceUsd !== null && answer.priceUsd <= maxPriceUsd;
