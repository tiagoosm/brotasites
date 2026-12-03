// The team's global search (E52): what may travel into a PostgREST ilike filter. Letters (with
// accents), digits, "@", ".", "_", "-" and spaces only, so commas, parentheses and wildcards
// never break the filter; at least 2 characters, at most 80.

const MAX = 80;

export function searchTerm(query: string): string | null {
  const clean = query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}@._ -]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX);
  return clean.length >= 2 ? clean : null;
}

/** At most this many results per group (sites, accounts, domains). */
export const SEARCH_LIMIT = 8;

export interface SearchResult {
  group: "site" | "account" | "domain";
  id: string;
  title: string;
  detail: string;
  href: string;
}
