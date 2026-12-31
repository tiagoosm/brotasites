import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ALL_SITES_PAGE,
  ALL_STATUSES,
  type AllSites,
  paidPlan,
  searchScope,
} from "@/lib/admin/all-sites";
import { stageSince } from "@/lib/admin/pipeline";
import { domainBySite } from "@/lib/admin/sites";
import { ownerEmails } from "./admin-owners";

// The reads behind Sites > "Todos". A read the list depends on throws when it fails, so the page
// shows an error and never an empty list; only the client's e-mail and the own domain, which are
// columns beside the site, are named in `unreadable` instead.

/** How many names, clients or domains one search may match. */
const MATCHES = 50;

interface Answer<T = Record<string, unknown>> {
  data: T[] | null;
  count?: number | null;
  error: { code?: string } | null;
}

function rowsOf<T>(answer: unknown, what: string): T[] {
  const { data, error } = answer as Answer<T>;
  if (error) throw new Error(`${what}: ${error.code ?? "error"}`);
  return data ?? [];
}

/** The PostgREST filter of a search: null matches nothing, "" everything. */
async function searchFilter(
  db: SupabaseClient,
  session: SupabaseClient,
  query: string,
): Promise<{ filter: string | null; truncated: boolean }> {
  if (!query.trim()) return { filter: "", truncated: false };
  const scope = searchScope(query);
  if (!scope) return { filter: null, truncated: false };
  const pattern = `%${scope.term}%`;
  const [names, hosts, orders, accounts] = await Promise.all([
    db
      .from("site_configs")
      .select("site_id")
      .ilike("draft->business->>name", pattern)
      .limit(MATCHES),
    db
      .from("site_domains")
      .select("site_id")
      .ilike("host", pattern)
      .neq("status", "removed")
      .limit(MATCHES),
    db.from("domain_orders").select("site_id").ilike("domain", pattern).limit(MATCHES),
    session.rpc("admin_accounts", {
      p_query: scope.term,
      p_filter: "",
      p_sort: "",
      p_limit: MATCHES,
      p_offset: 0,
    }),
  ]);
  if (accounts.error) throw new Error(`accounts: ${accounts.error.code ?? "error"}`);
  const found = [
    rowsOf<{ site_id: string | null }>(names, "names"),
    rowsOf<{ site_id: string | null }>(hosts, "domains"),
    rowsOf<{ site_id: string | null }>(orders, "domain orders"),
  ];
  const ids = [...new Set(found.flat().flatMap((row) => row.site_id ?? []))];
  const owners = ((accounts.data as { rows?: { userId: string }[] } | null)?.rows ?? []).map(
    (row) => row.userId,
  );
  const any = [
    ids.length > 0 && `id.in.(${ids.join(",")})`,
    owners.length > 0 && `owner_id.in.(${owners.join(",")})`,
    scope.address && `subdomain.ilike.${scope.address}`,
  ].filter(Boolean);
  return {
    filter: any.length > 0 ? any.join(",") : null,
    truncated: owners.length >= MATCHES || found.some((rows) => rows.length >= MATCHES),
  };
}

export async function loadAllSites(
  db: SupabaseClient,
  session: SupabaseClient,
  ask: { q: string; status: string; page: number },
): Promise<AllSites> {
  const { filter, truncated } = await searchFilter(db, session, ask.q);
  const base = { page: ask.page, pageSize: ALL_SITES_PAGE, truncated };
  if (filter === null) return { ...base, rows: [], total: 0, all: 0, counts: {}, unreadable: [] };

  const list = () => {
    const query = db
      .from("sites")
      .select(
        "id, owner_id, subdomain, status, offline_by, delete_after, status_changed_at, updated_at, site_configs(name:draft->business->>name), payments(purpose, status, plan)",
        { count: "exact" },
      );
    const scoped = filter ? query.or(filter) : query;
    return (ask.status ? scoped.eq("status", ask.status) : scoped)
      .order("updated_at", { ascending: false })
      .order("id", { ascending: true })
      .range(ask.page * ALL_SITES_PAGE, (ask.page + 1) * ALL_SITES_PAGE - 1);
  };
  const countOf = (status: string) => {
    const query = db.from("sites").select("id", { count: "exact", head: true });
    return (filter ? query.or(filter) : query).eq("status", status);
  };
  const [answer, ...tallies] = await Promise.all([list(), ...ALL_STATUSES.map(countOf)]);
  const rows = rowsOf<Record<string, unknown>>(answer, "sites");
  const counts: Record<string, number> = {};
  ALL_STATUSES.forEach((status, index) => {
    const tally = tallies[index] as unknown as Answer;
    if (tally.error) throw new Error(`count of ${status}: ${tally.error.code ?? "error"}`);
    if (tally.count) counts[status] = tally.count;
  });

  const ids = rows.map((row) => row.id as string);
  const none = Promise.resolve({ data: [], error: null });
  const [owners, connected, orders, given] = await Promise.all([
    ownerEmails(
      db,
      rows.map((row) => row.owner_id as string),
    ),
    ids.length
      ? db
          .from("site_domains")
          .select("site_id, host, status")
          .in("site_id", ids)
          .neq("status", "removed")
      : none,
    ids.length
      ? db.from("domain_orders").select("site_id, domain, state, created_at").in("site_id", ids)
      : none,
    ids.length ? db.from("site_courtesies").select("site_id").in("site_id", ids) : none,
  ]);
  const unreadable: string[] = [];
  if (owners.failed) unreadable.push("e-mails dos clientes");
  const domainsFailed = Boolean(connected.error || orders.error);
  if (domainsFailed) unreadable.push("domínios próprios");
  if (given.error) unreadable.push("cortesias");
  if (unreadable.length > 0)
    console.error(`[admin/sites/all] could not read: ${unreadable.join(", ")}`);
  const domains = domainsFailed
    ? null
    : domainBySite((connected.data ?? []) as never, (orders.data ?? []) as never);

  const courtesies = new Set(
    ((given.data ?? []) as { site_id: string }[]).map((row) => row.site_id),
  );

  return {
    ...base,
    total: (answer as unknown as Answer).count ?? rows.length,
    all: Object.values(counts).reduce((sum, count) => sum + count, 0),
    counts,
    unreadable,
    rows: rows.map((row) => {
      const id = row.id as string;
      const config = (Array.isArray(row.site_configs) ? row.site_configs[0] : row.site_configs) as {
        name?: string | null;
      } | null;
      const updatedAt = row.updated_at as string;
      const since = stageSince({
        statusChangedAt: (row.status_changed_at as string | null) ?? null,
        updatedAt,
      });
      const paid = paidPlan(row.payments as never);
      return {
        id,
        name: config?.name || null,
        ownerEmail: owners.emails.get(row.owner_id as string) ?? null,
        status: row.status as string,
        offlineBy: (row.offline_by as string | null) ?? null,
        deleteAfter: (row.delete_after as string | null) ?? null,
        since: since.at,
        sinceEstimated: since.estimated,
        plan: paid?.plan ?? null,
        refunded: paid?.refunded ?? false,
        ...(courtesies.has(id) && { courtesy: true as const }),
        subdomain: (row.subdomain as string | null) ?? null,
        domain: domains?.get(id) ?? null,
        updatedAt,
      };
    }),
  };
}
