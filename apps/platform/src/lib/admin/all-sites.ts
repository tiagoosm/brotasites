import { isPlanId, type PlanId } from "@/config/pricing";
import { searchTerm, teamStatusLabel } from "./search";
import { addressPattern, type SiteDomainState } from "./sites";

// Sites > "Todos": every site, drafts included, with the count of each status as its filter.

export const ALL_SITES_PAGE = 20;

/** Every status the database accepts, in the order a site goes through them. */
export const ALL_STATUSES = [
  "draft",
  "generating_directions",
  "awaiting_direction_choice",
  "building",
  "in_review",
  "awaiting_approval",
  "publishing",
  "live",
  "grace",
  "offline",
  "needs_attention",
  "suspended",
  "generating",
  "failed",
] as const;

export interface AllSitesRow {
  id: string;
  name: string | null;
  ownerEmail: string | null;
  status: string;
  offlineBy: string | null;
  deleteAfter: string | null;
  /** When it entered its status; estimated from the last change when that was not recorded. */
  since: string;
  sinceEstimated: boolean;
  /** The plan paid for, from the publishing payment; null while nothing was paid. */
  plan: PlanId | null;
  refunded: boolean;
  /** E67: published by the team's courtesy. */
  courtesy?: true;
  subdomain: string | null;
  domain: SiteDomainState | null;
  updatedAt: string;
}

export interface AllSites {
  rows: AllSitesRow[];
  /** Sites in the list with the status filter; `all` without it. */
  total: number;
  all: number;
  counts: Record<string, number>;
  page: number;
  pageSize: number;
  /** The search matched more names, clients or domains than one read takes. */
  truncated: boolean;
  /** Columns that could not be read: they say "sem dados". */
  unreadable: string[];
}

/**
 * What to look for: a name, an e-mail or an address (a whole link too). `address` is the pattern
 * for the site's own name on our domain, null when what was typed cannot be one.
 */
export function searchScope(query: string): { term: string; address: string | null } | null {
  const bare = query
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "");
  const term = searchTerm(bare);
  if (!term) return null;
  return { term, address: /[@\s]/.test(term) ? null : addressPattern(term) };
}

interface PaymentRow {
  purpose: string;
  status: string;
  plan?: string | null;
}

export function paidPlan(
  payments: PaymentRow[] | null | undefined,
): { plan: PlanId; refunded: boolean } | null {
  const publishing = (payments ?? []).filter((payment) => payment.purpose === "publish");
  const found =
    publishing.find((payment) => payment.status === "paid") ??
    publishing.find((payment) => payment.status === "refunded");
  if (!found || !isPlanId(found.plan)) return null;
  return { plan: found.plan, refunded: found.status === "refunded" };
}

export function statusCounts(
  counts: Record<string, number>,
): { status: string; label: string; count: number }[] {
  return ALL_STATUSES.flatMap((status) => {
    const count = counts[status] ?? 0;
    return count > 0 ? [{ status, label: teamStatusLabel(status), count }] : [];
  });
}
