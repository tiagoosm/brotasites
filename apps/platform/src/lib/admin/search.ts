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

/** A site's status in the team's words (the client's labels in lib/site-status speak to them). */
const teamStatusLabels: Record<string, string> = {
  draft: "Rascunho",
  generating_directions: "Gerando direções",
  awaiting_direction_choice: "Escolhendo direção",
  building: "Montando",
  in_review: "Em revisão",
  awaiting_approval: "Aguardando aprovação",
  publishing: "Publicando",
  live: "No ar",
  needs_attention: "Precisa de atenção",
  suspended: "Suspenso",
  grace: "Em carência",
  offline: "Fora do ar",
  generating: "Gerando (1.1)",
  failed: "Falhou (1.1)",
};

export function teamStatusLabel(status: string): string {
  return teamStatusLabels[status] ?? status;
}
