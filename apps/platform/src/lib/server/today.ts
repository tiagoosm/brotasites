import { REVIEW_INCIDENT_MESSAGE } from "@brotasites/schema/job-error";
import { categoryInfo } from "@brotasites/schema/v1.2";
import type { SupabaseClient } from "@supabase/supabase-js";
import { aiBudget, budgetLevel } from "@/lib/admin/budget";
import { domainActions, domainAlertText } from "@/lib/admin/domain-alerts";
import { formatUsd } from "@/lib/admin/format";
import { saoPauloDay } from "@/lib/admin/services";
import type { OpenRefund } from "@/lib/admin/sites";
import {
  disputeItem,
  reconcileItem,
  refundContext,
  refundTitle,
  routineStaleItem,
  serviceAlerts,
  sortToday,
  stripeEventItem,
  type TodayAnswer,
  type TodayItem,
  unpaidFailures,
} from "@/lib/admin/today";
import { failuresBySite } from "@/lib/job-failures";
import { STUCK_JOB_MINUTES } from "@/lib/server/generation";
import { loadServicesView } from "@/lib/server/services/view";
import { runningCutoff } from "@/lib/stuck-job";

// "Hoje" (E52): what needs the team, from each source on its own. The team's page
// (api/admin/today) and the daily alert email (api/cron/*) read the same list. A source that fails to read
// is named in "unreadable" (the page says so) and never counts as "nothing pending"; the rest
// still shows. Only names, states and plain-words causes leave here, never raw secrets: the
// failure lines are the masked summaries the queue already shows (lib/job-failures).

const PAYMENT_DAYS = 30;
/** Disputes stay on the list this long (Stripe's answer windows are shorter). */
const DISPUTE_DAYS = 120;
/** Stripe events not applied, kept on the list for a week (never-processed ones until fixed). */
const STRIPE_EVENT_DAYS = 7;
const LIMIT = 50;

type Db = { db: SupabaseClient };

const siteName = (row: { site_configs?: unknown; subdomain?: string | null }) => {
  const config = Array.isArray(row.site_configs) ? row.site_configs[0] : row.site_configs;
  return (
    (config as { name?: string | null } | null)?.name ||
    (row.subdomain ? `${row.subdomain}` : "Site sem nome")
  );
};

const siteHref = (id: string) => `/admin/sites/${id}`;

async function reviews({ db }: Db): Promise<TodayItem[]> {
  const { data, error } = await db
    .from("sites")
    .select(
      "id, subdomain, updated_at, site_configs(name:draft->business->>name, category:draft->business->>category, city:draft->business->>city)",
    )
    .eq("status", "in_review")
    .order("updated_at", { ascending: true })
    .limit(LIMIT);
  if (error) throw error;
  return (data ?? []).map((row) => {
    const config = (Array.isArray(row.site_configs) ? row.site_configs[0] : row.site_configs) as {
      category?: string | null;
      city?: string | null;
    } | null;
    const category = config?.category
      ? (categoryInfo(config.category)?.label ?? config.category)
      : null;
    return {
      kind: "review",
      id: `review-${row.id}`,
      title: siteName(row),
      context:
        [category, config?.city, row.subdomain].filter(Boolean).join(" · ") ||
        "Aguarda a revisão de uma pessoa.",
      since: row.updated_at as string,
      severity: "routine",
      href: siteHref(row.id as string),
    };
  });
}

async function suspended({ db }: Db): Promise<TodayItem[]> {
  const { data, error } = await db
    .from("sites")
    .select("id, subdomain, updated_at, status_message, site_configs(name:draft->business->>name)")
    .eq("status", "suspended")
    .order("updated_at", { ascending: true })
    .limit(LIMIT);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    kind: "suspended",
    id: `suspended-${row.id}`,
    title: siteName(row),
    context: "Suspenso pela equipe: decida se libera ou mantém.",
    since: row.updated_at as string,
    severity: "attention",
    href: siteHref(row.id as string),
  }));
}

async function failed({ db }: Db): Promise<TodayItem[]> {
  const { data, error } = await db
    .from("sites")
    .select("id, subdomain, updated_at, status_message, site_configs(name:draft->business->>name)")
    .eq("status", "needs_attention")
    .order("updated_at", { ascending: true })
    .limit(LIMIT);
  if (error) throw error;
  const ids = (data ?? []).map((row) => row.id as string);
  const jobs = ids.length
    ? await db
        .from("jobs")
        .select("site_id, id, kind, status, error, payload, created_at, finished_at")
        .in("site_id", ids)
        .eq("status", "failed")
        .order("created_at", { ascending: false })
        .limit(200)
    : { data: [], error: null };
  if (jobs.error) throw jobs.error;
  const failureOf = failuresBySite(jobs.data ?? []);
  return (data ?? []).map((row) => {
    const failure = failureOf.get(row.id as string);
    return {
      kind: "failed",
      id: `failed-${row.id}`,
      title: siteName(row),
      context: failure
        ? `${failure.step}: ${failure.summary}`
        : row.status_message === REVIEW_INCIDENT_MESSAGE
          ? "A revisão automática não fechou o site depois da cascata; veja o relatório."
          : "Precisa de atenção; sem falha registrada.",
      since: failure?.at ?? (row.updated_at as string),
      severity: "urgent",
      href: siteHref(row.id as string),
      actions: [{ kind: "retry_site", id: row.id as string }],
    };
  });
}

async function stuckJobs({ db }: Db): Promise<TodayItem[]> {
  const since = new Date(Date.now() - STUCK_JOB_MINUTES * 60_000).toISOString();
  const [queued, running] = await Promise.all([
    db
      .from("jobs")
      .select("id", { count: "exact", head: true })
      .eq("status", "queued")
      .lt("created_at", since),
    // As isStuck(): a running job without a start time counts from its creation.
    db
      .from("jobs")
      .select("id", { count: "exact", head: true })
      .eq("status", "running")
      .or(
        `started_at.lt.${runningCutoff()},and(started_at.is.null,created_at.lt.${runningCutoff()})`,
      ),
  ]);
  if (queued.error) throw queued.error;
  if (running.error) throw running.error;
  const total = (queued.count ?? 0) + (running.count ?? 0);
  if (total === 0) return [];
  return [
    {
      kind: "stuck_jobs",
      id: "stuck-jobs",
      title: total === 1 ? "1 tarefa parada" : `${total} tarefas paradas`,
      context: "Na fila ou rodando além do limite. Veja o Funil para o estado da geração.",
      since: null,
      severity: "urgent",
      href: "/admin/visao-geral",
    },
  ];
}

async function refunds({ db }: Db): Promise<TodayItem[]> {
  const { data, error } = await db.rpc("server_open_refunds", { p_limit: LIMIT });
  if (error) throw error;
  return ((data as OpenRefund[] | null) ?? []).map((row) => ({
    kind: "refund",
    id: `refund-${row.id}`,
    title: refundTitle(row.kind, row.subdomain),
    context: refundContext(row.amount_cents),
    since: row.requested_at,
    severity: "urgent",
    href: row.site_id ? siteHref(row.site_id) : "/admin/sites",
  }));
}

async function domains({ db }: Db): Promise<TodayItem[]> {
  const { data, error } = await db
    .from("domain_orders")
    .select("id, domain, state, alert, alerted_at")
    .not("alert", "is", null)
    .order("alerted_at", { ascending: true })
    .limit(LIMIT);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    kind: "domain",
    id: `domain-${row.id}`,
    title: row.domain as string,
    context: domainAlertText(row.alert as string),
    since: (row.alerted_at as string | null) ?? null,
    severity: "attention",
    href: "/admin/dominios",
    actions: domainActions(row.state as string, row.alert as string).map((kind) => ({
      kind,
      id: row.id as string,
    })),
  }));
}

async function deletions({ db }: Db): Promise<TodayItem[]> {
  const { data, error } = await db
    .from("sites")
    .select("id, subdomain, delete_after, site_configs(name:draft->business->>name)")
    .not("deletion_error", "is", null)
    .order("delete_after", { ascending: true })
    .limit(LIMIT);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    kind: "deletion",
    id: `deletion-${row.id}`,
    title: siteName(row),
    context: "A exclusão agendada falhou. Abra o site para ver o erro e tentar de novo.",
    since: (row.delete_after as string | null) ?? null,
    severity: "attention",
    href: siteHref(row.id as string),
  }));
}

async function disputes({ db }: Db): Promise<TodayItem[]> {
  const since = new Date(Date.now() - DISPUTE_DAYS * 86_400_000).toISOString();
  const { data, error } = await db
    .from("payments")
    .select("id, site_id, amount_cents, disputed_at, dispute_status, sites(subdomain)")
    .gte("disputed_at", since)
    // A dispute won (or closed with no loss) needs nothing more (E53 PR 4).
    .or("dispute_status.is.null,dispute_status.eq.lost")
    .order("disputed_at", { ascending: true })
    .limit(LIMIT);
  if (error) throw error;
  return (data ?? []).map((row) => {
    const site = Array.isArray(row.sites) ? row.sites[0] : row.sites;
    return disputeItem({
      id: row.id as string,
      site_id: (row.site_id as string | null) ?? null,
      amount_cents: row.amount_cents as number,
      disputed_at: row.disputed_at as string,
      dispute_status: (row.dispute_status as string | null) ?? null,
      subdomain: (site as { subdomain?: string | null } | null)?.subdomain ?? null,
    });
  });
}

async function reconciliation({ db }: Db): Promise<TodayItem[]> {
  const { data, error } = await db
    .from("stripe_reconciliation")
    .select("id, problem, found_at, payments(site_id, amount_cents, sites(subdomain))")
    .is("resolved_at", null)
    .order("found_at", { ascending: true })
    .limit(LIMIT);
  if (error) throw error;
  return (data ?? []).map((row) => {
    const one = <T>(value: T | T[] | null | undefined) =>
      (Array.isArray(value) ? value[0] : value) ?? null;
    const payment = one(row.payments as Record<string, unknown> | Record<string, unknown>[]);
    const site = one(payment?.sites as { subdomain?: string | null } | null | undefined);
    return reconcileItem({
      id: row.id as string,
      problem: row.problem as string,
      found_at: row.found_at as string,
      site_id: (payment?.site_id as string | null | undefined) ?? null,
      subdomain: site?.subdomain ?? null,
      amount_cents: Number(payment?.amount_cents ?? 0),
    });
  });
}

/** Orders the managed domains' routine still has to move (20261202000000_domain_orders.sql). */
const OPEN_ORDER_STATES = [
  "requested",
  "registering",
  "registry_pending",
  "registered",
  "dns_pending",
  "activating",
];

// E54 PR 3: the routine runs every 15 minutes (Trigger.dev); orders waiting while it has not
// finished a good run for an hour mean the schedule stopped.
async function domainRoutine({ db }: Db): Promise<TodayItem[]> {
  const [run, open] = await Promise.all([
    db.from("routine_runs").select("last_ok_at").eq("name", "domain_orders").maybeSingle(),
    db
      .from("domain_orders")
      .select("id", { count: "exact", head: true })
      // Plus a domain on the air whose holder email the routine still checks.
      .or(`state.in.(${OPEN_ORDER_STATES.join(",")}),and(state.eq.active,verification.eq.pending)`),
  ]);
  if (run.error) throw run.error;
  if (open.error) throw open.error;
  const item = routineStaleItem({
    lastOkAt: (run.data?.last_ok_at as string | null | undefined) ?? null,
    openOrders: open.count ?? 0,
  });
  return item ? [item] : [];
}

async function stripeEvents({ db }: Db): Promise<TodayItem[]> {
  const since = new Date(Date.now() - STRIPE_EVENT_DAYS * 86_400_000).toISOString();
  const { data, error } = await db
    .from("stripe_events")
    .select("event_id, type, error, received_at")
    .not("error", "is", null)
    // A week of problems; a failure never processed stays until someone resends it.
    .or(`received_at.gte.${since},processed_at.is.null`)
    .order("received_at", { ascending: true })
    .limit(LIMIT);
  if (error) throw error;
  return (data ?? []).map((row) =>
    stripeEventItem({
      event_id: row.event_id as string,
      type: row.type as string,
      error: row.error as string,
      received_at: row.received_at as string,
    }),
  );
}

async function payments({ db }: Db): Promise<TodayItem[]> {
  const since = new Date(Date.now() - PAYMENT_DAYS * 86_400_000).toISOString();
  const { data, error } = await db
    .from("payments")
    .select("id, site_id, created_at, sites(subdomain)")
    .eq("status", "failed")
    .not("site_id", "is", null)
    .gte("created_at", since)
    .order("created_at", { ascending: true })
    .limit(LIMIT);
  if (error) throw error;
  const siteIds = [...new Set((data ?? []).map((row) => row.site_id as string))];
  const paid = siteIds.length
    ? await db.from("payments").select("site_id").eq("status", "paid").in("site_id", siteIds)
    : { data: [], error: null };
  if (paid.error) throw paid.error;
  const paidSites = new Set((paid.data ?? []).map((row) => row.site_id as string));
  const subdomainOf = new Map(
    (data ?? []).map((row) => {
      const site = Array.isArray(row.sites) ? row.sites[0] : row.sites;
      return [row.id as string, (site as { subdomain?: string | null } | null)?.subdomain];
    }),
  );
  return unpaidFailures(
    (data ?? []).map((row) => ({
      id: row.id as string,
      site_id: row.site_id as string,
      created_at: row.created_at as string,
    })),
    paidSites,
  ).map((row) => {
    const subdomain = subdomainOf.get(row.id);
    return {
      kind: "payment",
      id: `payment-${row.id}`,
      title: `Pagamento recusado${subdomain ? ` · ${subdomain}` : ""}`,
      context: "Ainda sem pagamento aprovado. O cliente vê o aviso na página do site.",
      since: row.created_at,
      severity: "attention",
      href: siteHref(row.site_id as string),
    };
  });
}

async function budget({ db }: Db): Promise<TodayItem[]> {
  // The same figure as the overview's "today": the São Paulo day's row, none meaning nothing spent.
  const { data, error } = await db
    .from("ai_spend")
    .select("usd")
    .eq("day", saoPauloDay())
    .maybeSingle();
  if (error) throw error;
  const spent = data ? Number(data.usd) : 0;
  if (!Number.isFinite(spent)) throw new Error("no_spend");
  const limits = aiBudget();
  const { level, ratio } = budgetLevel(spent, limits);
  if (level === "ok") return [];
  return [
    {
      kind: "budget",
      id: "budget",
      title:
        level === "over"
          ? "O orçamento diário de IA acabou"
          : "O orçamento diário de IA passou do alerta",
      context: `${formatUsd(spent)} de ${formatUsd(limits.dailyBudgetUsd)} (${Math.round(ratio * 100)}%).${level === "over" ? " Hoje o motor trabalha sozinho." : ""}`,
      since: null,
      severity: level === "over" ? "urgent" : "attention",
      href: "/admin/custos",
    },
  ];
}

async function services({ db }: Db): Promise<TodayItem[]> {
  return serviceAlerts((await loadServicesView(db)).services);
}

const SOURCES: [string, (admin: Db) => Promise<TodayItem[]>][] = [
  ["pedidos de desistência", refunds],
  ["sites que precisam de atenção", failed],
  ["tarefas paradas", stuckJobs],
  ["orçamento de IA", budget],
  ["uso dos serviços", services],
  ["alertas de domínio", domains],
  ["rotina de domínios", domainRoutine],
  ["exclusões agendadas", deletions],
  ["pagamentos recusados", payments],
  ["disputas na Stripe", disputes],
  ["eventos da Stripe", stripeEvents],
  ["conciliação com a Stripe", reconciliation],
  ["sites suspensos", suspended],
  ["fila de revisão", reviews],
];

export async function collectToday(db: SupabaseClient): Promise<TodayAnswer> {
  const results = await Promise.allSettled(SOURCES.map(([, read]) => read({ db })));
  const items: TodayItem[] = [];
  const unreadable: string[] = [];
  results.forEach((result, index) => {
    if (result.status === "fulfilled") items.push(...result.value);
    else {
      const label = SOURCES[index]?.[0] ?? "uma das fontes";
      unreadable.push(label);
      // The code only (a Postgres or PostgREST code), never the message: enough to look it up.
      const code = (result.reason as { code?: string } | null)?.code ?? "unknown";
      console.error(`[admin/today] could not read "${label}": ${code}`);
    }
  });
  return { items: sortToday(items), unreadable };
}
