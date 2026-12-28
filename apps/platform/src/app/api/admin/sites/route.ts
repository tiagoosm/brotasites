import { paidPlan } from "@/lib/admin/all-sites";
import {
  type AdminSiteRow,
  addressPattern,
  domainBySite,
  type OpenRefund,
} from "@/lib/admin/sites";
import { adminErrors, requireAdmin } from "@/lib/server/admin";
import { ownerEmails } from "@/lib/server/admin-owners";
import { json, refuse } from "@/lib/server/guard";
import { errors } from "@/lib/server/session";

// Team panel, published sites (E42): search by address, filters "No ar", "Fora do ar" and
// "Exclusão agendada", a page at a time, and how many deletions are scheduled. The search goes
// in the team's own fetch, never in the page's address.
// E54: "Em carência" (hosting ended, still online) and "Sem renovação" (offline by the routine).
const FILTERS = ["", "live", "grace", "unpaid", "offline", "scheduled"] as const;
const PAGE_SIZE = 20;

/** The few filters this list chains; the full builder type is too deep for the compiler. */
interface SiteQuery {
  in(column: string, values: string[]): SiteQuery;
  eq(column: string, value: string): SiteQuery;
  is(column: string, value: null): SiteQuery;
  not(column: string, operator: string, value: null): SiteQuery;
  ilike(column: string, pattern: string): SiteQuery;
  order(column: string, options: { ascending: boolean }): SiteQuery;
  range(
    from: number,
    to: number,
  ): PromiseLike<{ data: Record<string, unknown>[] | null; error: unknown; count: number | null }>;
}

export async function GET(request: Request) {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  const params = new URL(request.url).searchParams;
  const query = (params.get("q") ?? "").trim().slice(0, 120);
  const filter = (params.get("filter") ?? "") as (typeof FILTERS)[number];
  const page = Math.max(0, Math.min(5000, Number.parseInt(params.get("page") ?? "0", 10) || 0));
  if (!FILTERS.includes(filter)) return refuse(400, adminErrors.badRequest);

  let rows = (admin.db.from("sites") as unknown as { select: (...args: unknown[]) => SiteQuery })
    .select(
      "id, owner_id, subdomain, status, offline_by, delete_after, deletion_by, deletion_attempts, deletion_error, published_at, site_configs(name:draft->business->>name), payments(purpose, status, plan)",
      { count: "exact" },
    )
    .not("published_at", "is", null);
  if (filter === "live") rows = rows.in("status", ["live", "grace"]);
  if (filter === "grace") rows = rows.eq("status", "grace");
  if (filter === "unpaid") rows = rows.eq("status", "offline").eq("offline_by", "system");
  if (filter === "offline") rows = rows.eq("status", "offline").is("delete_after", null);
  if (filter === "scheduled") rows = rows.not("delete_after", "is", null);
  const pattern = addressPattern(query);
  if (query && !pattern)
    return json({
      rows: [],
      total: 0,
      scheduled: 0,
      openRefunds: [],
      unreadable: [],
      page,
      pageSize: PAGE_SIZE,
    });
  if (pattern) rows = rows.ilike("subdomain", pattern);
  rows =
    filter === "scheduled"
      ? rows.order("delete_after", { ascending: true })
      : rows.order("published_at", { ascending: false });

  const [list, scheduled, refunds] = await Promise.all([
    rows.range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1),
    admin.db
      .from("sites")
      .select("id", { count: "exact", head: true })
      .not("delete_after", "is", null),
    // E43: withdrawals the team still has to refund at the payment provider.
    admin.db.rpc("server_open_refunds", { p_limit: 100 }),
  ]);
  if (list.error) return refuse(500, errors.unavailable);
  const data = list.data ?? [];
  const ids = data.map((row) => row.id as string);
  // E52: the "No ar" columns, each read on its own; one that fails is named, never shown as 0.
  const [owners, connected, orders, publishes] = await Promise.allSettled([
    ownerEmails(
      admin.db,
      data.map((row) => row.owner_id as string),
    ),
    ids.length
      ? admin.db
          .from("site_domains")
          .select("site_id, host, status")
          .in("site_id", ids)
          .neq("status", "removed")
      : Promise.resolve({ data: [], error: null }),
    ids.length
      ? admin.db
          .from("domain_orders")
          .select("site_id, domain, state, created_at")
          .in("site_id", ids)
      : Promise.resolve({ data: [], error: null }),
    ids.length
      ? admin.db.rpc("server_site_publish_facts", { p_site_ids: ids })
      : Promise.resolve({ data: [], error: null }),
  ]);
  const unreadable: string[] = [];
  const read = <T>(
    outcome: PromiseSettledResult<{ data: T[] | null; error: unknown }>,
    label: string,
  ): T[] | null => {
    if (outcome.status === "fulfilled" && !outcome.value.error) return outcome.value.data ?? [];
    unreadable.push(label);
    const code =
      outcome.status === "rejected"
        ? "rejected"
        : ((outcome.value.error as { code?: string } | null)?.code ?? "error");
    console.error(`[admin/sites] could not read "${label}": ${code}`);
    return null;
  };
  const connectedRows = read(connected as never, "domínios conectados") as
    | { site_id: string; host: string; status: string }[]
    | null;
  const orderRows = read(orders as never, "pedidos de domínio") as
    | { site_id: string | null; domain: string; state: string; created_at: string }[]
    | null;
  const publishRows = read(publishes as never, "publicações") as
    | { site_id: string; versions: number; last_deploy_at: string | null }[]
    | null;
  if (owners.status === "rejected" || owners.value.failed) {
    unreadable.push("e-mails dos clientes");
    console.error('[admin/sites] could not read "e-mails dos clientes"');
  }
  const emails = owners.status === "fulfilled" ? owners.value.emails : new Map<string, string>();
  const domains = connectedRows && orderRows ? domainBySite(connectedRows, orderRows) : null;
  const facts = publishRows ? new Map(publishRows.map((fact) => [fact.site_id, fact])) : null;

  const result: AdminSiteRow[] = data.map((row) => {
    const config = Array.isArray(row.site_configs) ? row.site_configs[0] : row.site_configs;
    const id = row.id as string;
    return {
      id,
      subdomain: (row.subdomain as string | null) ?? null,
      name: ((config as { name?: string | null } | null)?.name ?? null) || null,
      status: row.status as string,
      offlineBy: (row.offline_by as string | null) ?? null,
      deleteAfter: (row.delete_after as string | null) ?? null,
      deletionBy: (row.deletion_by as string | null) ?? null,
      deletionAttempts: (row.deletion_attempts as number | null) ?? 0,
      deletionError: (row.deletion_error as string | null) ?? null,
      publishedAt: (row.published_at as string | null) ?? null,
      plan: paidPlan(row.payments as never)?.plan ?? null,
      ownerEmail: emails.get(row.owner_id as string) ?? null,
      domain: domains?.get(id) ?? null,
      version: facts ? (facts.get(id)?.versions ?? 0) : null,
      lastDeployAt: facts?.get(id)?.last_deploy_at ?? null,
    };
  });
  return json({
    rows: result,
    total: list.count ?? result.length,
    scheduled: scheduled.count ?? 0,
    openRefunds: (refunds.data as OpenRefund[] | null) ?? [],
    unreadable,
    page,
    pageSize: PAGE_SIZE,
  });
}
