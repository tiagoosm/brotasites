import { domainsConfig } from "@/config/domains";
import type { Availability, DomainRegistrar } from "./registrar";

// Domain names to offer a client (E51 part 3): built from the business name (and what the
// client typed), then checked with the registrars, so every name offered can be registered
// now. 3 to 6 names; a premium or taken name is never offered.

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

/** The endings offered, in the order of config/domains.ts. */
export const offeredEndings = () => Object.keys(domainsConfig.registrarByTld);

/**
 * The candidate names, best first: what the client typed (whole, if it has an ending we offer),
 * then the business name joined, with hyphens, without small words, and with the city.
 */
export function domainCandidates(input: {
  name?: string;
  city?: string;
  typed?: string;
}): string[] {
  const endings = offeredEndings();
  const typed = (input.typed ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");
  const exact = endings.find(
    (ending) => typed.endsWith(ending) && LABEL.test(typed.slice(0, -ending.length)),
  );
  const labels: string[] = [];
  const add = (label: string) => {
    if (label.length >= 2 && LABEL.test(label) && !labels.includes(label)) labels.push(label);
  };
  const typedWords = words(exact ? typed.slice(0, -exact.length) : typed);
  if (typedWords.length) {
    add(typedWords.join(""));
    add(typedWords.join("-"));
  }
  const name = words(input.name ?? "");
  if (name.length) {
    add(name.join(""));
    add(name.filter((word) => !SMALL_WORDS.has(word)).join(""));
    add(name.join("-"));
    const city = words(input.city ?? "").join("");
    if (city) add(`${name.filter((word) => !SMALL_WORDS.has(word)).join("")}${city}`);
  }
  const names = labels
    .filter((label) => label.length <= 63)
    .flatMap((label) => endings.map((ending) => `${label}${ending}`));
  const ordered = exact ? [typed, ...names.filter((name) => name !== typed)] : names;
  return ordered.slice(0, 16);
}

/**
 * Checks the candidates with their registrars (one call per registrar) and keeps the ones that
 * can be registered now, in the candidates' order, at most MAX_SUGGESTIONS. A registrar that
 * fails leaves its names out (never offered unchecked).
 */
export async function availableDomains(
  candidates: string[],
  registrarFor: (domain: string) => DomainRegistrar | null,
): Promise<{ domain: string }[]> {
  const groups = new Map<DomainRegistrar, string[]>();
  const byName = new Map<string, DomainRegistrar>();
  for (const domain of candidates) {
    const registrar = registrarFor(domain);
    if (!registrar) continue;
    const key = [...groups.keys()].find((known) => known.name === registrar.name) ?? registrar;
    groups.set(key, [...(groups.get(key) ?? []), domain]);
    byName.set(domain, key);
  }
  const answers = new Map<string, Availability>();
  await Promise.all(
    [...groups.entries()].map(async ([registrar, domains]) => {
      const checked = await registrar.check(domains).catch(() => []);
      for (const answer of checked) answers.set(answer.domain, answer);
    }),
  );
  return candidates
    .filter((domain) => answers.get(domain)?.available === true)
    .slice(0, MAX_SUGGESTIONS)
    .map((domain) => ({ domain }));
}
