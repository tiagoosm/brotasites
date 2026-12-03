import { aiBudget, budgetLevel } from "@/lib/admin/budget";
import { domainAlertText } from "@/lib/admin/domain-alerts";
import { formatUsd } from "@/lib/admin/format";
import type { OpenRefund } from "@/lib/admin/sites";
import { refundContext, sortToday, type TodayItem } from "@/lib/admin/today";
import { failuresBySite } from "@/lib/job-failures";
import { type AdminContext, requireAdmin } from "@/lib/server/admin";
import { STUCK_JOB_MINUTES } from "@/lib/server/generation";
import { json } from "@/lib/server/guard";
import { runningCutoff } from "@/lib/stuck-job";

// "Hoje" (E52): what needs the team, from each source on its own. A source that fails to read
// is named in "unreadable" (the page says so) and never counts as "nothing pending"; the rest
// still shows. Only names, states and plain-words causes leave here, never raw secrets: the
// failure lines are the masked summaries the queue already shows (lib/job-failures).

const PAYMENT_DAYS = 30;
const LIMIT = 50;

type Db = AdminContext;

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
    .select("id, subdomain, updated_at, site_configs(name:draft->business->>name)")
    .eq("status", "in_review")
    .order("updated_at", { ascending: true })
    .limit(LIMIT);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    kind: "review",
    id: `review-${row.id}`,
    title: siteName(row),
    context: row.subdomain
      ? `${row.subdomain} · aguarda a revisão de uma pessoa.`
      : "Aguarda a revisão de uma pessoa.",
    since: row.updated_at as string,
    severity: "routine",
    href: siteHref(row.id as string),
  }));
}

async function failed({ db }: Db): Promise<TodayItem[]> {
  const { data, error } = await db
    .from("sites")
    .select("id, subdomain, updated_at, site_configs(name:draft->business->>name)")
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
        : "Precisa de atenção; sem falha registrada.",
      since: failure?.at ?? (row.updated_at as string),
      severity: "urgent",
      href: siteHref(row.id as string),
      action: { kind: "retry_site", id: row.id as string },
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
    db
      .from("jobs")
      .select("id", { count: "exact", head: true })
      .eq("status", "running")
      .lt("started_at", runningCutoff()),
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
    title: `Desistência${row.subdomain ? ` · ${row.subdomain}` : ""}`,
    context: `${refundContext(row.amount_cents, row.requested_at)}. Devolva no provedor e registre.`,
    since: row.requested_at,
    severity: "urgent",
    href: row.site_id ? siteHref(row.site_id) : "/admin/sites",
  }));
}

async function domains({ db }: Db): Promise<TodayItem[]> {
  const { data, error } = await db
    .from("domain_orders")
    .select("id, domain, alert, alerted_at")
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
    action: { kind: "domain_retry", id: row.id as string },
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

async function payments({ db }: Db): Promise<TodayItem[]> {
  const since = new Date(Date.now() - PAYMENT_DAYS * 86_400_000).toISOString();
  const { data, error } = await db
    .from("payments")
    .select("id, site_id, created_at, sites(subdomain)")
    .eq("status", "failed")
    .gte("created_at", since)
    .order("created_at", { ascending: true })
    .limit(LIMIT);
  if (error) throw error;
  return (data ?? []).map((row) => {
    const site = Array.isArray(row.sites) ? row.sites[0] : row.sites;
    const subdomain = (site as { subdomain?: string | null } | null)?.subdomain;
    return {
      kind: "payment",
      id: `payment-${row.id}`,
      title: `Pagamento recusado${subdomain ? ` · ${subdomain}` : ""}`,
      context: "O cliente vê o aviso na página do site e pode tentar de novo.",
      since: row.created_at as string,
      severity: "attention",
      href: siteHref(row.site_id as string),
    };
  });
}

async function budget({ session }: Db): Promise<TodayItem[]> {
  const { data, error } = await session.rpc("admin_overview");
  if (error) throw error;
  const spent = Number((data as { today?: { spentUsd?: number } } | null)?.today?.spentUsd ?? 0);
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

const SOURCES: [string, (admin: Db) => Promise<TodayItem[]>][] = [
  ["pedidos de desistência", refunds],
  ["sites que precisam de atenção", failed],
  ["tarefas paradas", stuckJobs],
  ["orçamento de IA", budget],
  ["alertas de domínio", domains],
  ["exclusões agendadas", deletions],
  ["pagamentos recusados", payments],
  ["fila de revisão", reviews],
];

export async function GET() {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  const results = await Promise.allSettled(SOURCES.map(([, read]) => read(admin)));
  const items: TodayItem[] = [];
  const unreadable: string[] = [];
  results.forEach((result, index) => {
    if (result.status === "fulfilled") items.push(...result.value);
    else unreadable.push(SOURCES[index]?.[0] ?? "uma das fontes");
  });
  return json({ items: sortToday(items), unreadable });
}
