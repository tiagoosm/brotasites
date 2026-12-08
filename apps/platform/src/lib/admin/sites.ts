// The team's list of published sites (E42): one row, and the address search.

export interface AdminSiteRow {
  id: string;
  subdomain: string | null;
  name: string | null;
  status: string;
  offlineBy: string | null;
  deleteAfter: string | null;
  deletionBy: string | null;
  deletionAttempts: number;
  deletionError: string | null;
  publishedAt: string | null;
  /** E52 "No ar": the plan bought, the owner's email, the own domain, version and last deploy. */
  plan: string | null;
  ownerEmail: string | null;
  domain: SiteDomainState | null;
  /** Finished publications; null when they could not be read. */
  version: number | null;
  lastDeployAt: string | null;
}

/** Escapes the search for an ilike pattern inside a PostgREST filter. */
export function addressPattern(query: string): string | null {
  const clean = query
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split(".")[0]
    ?.replace(/[^a-z0-9-]/g, "");
  return clean ? `%${clean}%` : null;
}

/** E43: a withdrawal the team still has to refund at the payment provider. */
export interface OpenRefund {
  id: string;
  site_id: string | null;
  subdomain: string | null;
  amount_cents: number;
  requested_at: string;
  /** 'withdrawal', 'team' or 'renewal' (E55). */
  kind?: string;
}

/** E52 "No ar": a site's address of its own, connected or still being ordered. */
export interface SiteDomainState {
  host: string;
  state: string;
  source: "connected" | "order";
}

/** E52: one row of "Em produção" and "Precisam de atenção". */
export interface PipelineRow {
  id: string;
  subdomain: string | null;
  name: string | null;
  status: string;
  since: string;
  sinceEstimated: boolean;
  band: "ok" | "attention" | "urgent";
  /** Sum of the site's model calls; null when they could not be read. */
  aiCostUsd: number | null;
  rounds: number;
  lastFailure: { step: string; summary: string; at: string } | null;
  ownerEmail: string | null;
  canRetry: boolean;
}

export interface PipelineAnswer {
  rows: PipelineRow[];
  unreadable: string[];
  /** More sites than the list holds: the page says so. */
  truncated?: boolean;
}

/** The connected domain when there is one (never a removed one), else the newest order. */
export function domainBySite(
  connected: { site_id: string; host: string; status: string }[],
  orders: { site_id: string | null; domain: string; state: string; created_at: string }[],
): Map<string, SiteDomainState> {
  const result = new Map<string, SiteDomainState>();
  const newest = [...orders].sort((a, b) => b.created_at.localeCompare(a.created_at));
  for (const order of newest) {
    if (order.site_id && !result.has(order.site_id))
      result.set(order.site_id, { host: order.domain, state: order.state, source: "order" });
  }
  for (const row of connected) {
    if (row.status === "removed") continue;
    result.set(row.site_id, { host: row.host, state: row.status, source: "connected" });
  }
  return result;
}
