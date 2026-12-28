import { domainsConfig } from "@/config/domains";
import { formatBRL } from "@/config/pricing";
import type { ServiceView } from "./services";
import { usageShare } from "./usage-format";

// "Hoje" (E52): what needs the team, in one list. The route collects each kind on its own
// (api/admin/today); these rules order it and say each line in plain words.

export type TodayKind =
  | "refund"
  | "failed"
  | "stuck_jobs"
  | "budget"
  | "domain"
  | "deletion"
  | "payment"
  | "dispute"
  | "stripe_event"
  | "reconcile"
  | "suspended"
  | "service"
  | "drawing"
  | "routine";

export type TodaySeverity = "urgent" | "attention" | "routine";

export interface TodayItem {
  kind: TodayKind;
  id: string;
  title: string;
  context: string;
  /** Since when it waits (ISO), when known. */
  since: string | null;
  severity: TodaySeverity;
  /** Where the team handles it. */
  href: string;
  /** Actions the queue can run in place (each with a confirmation). */
  actions?: { kind: "retry_site" | "domain_retry" | "domain_resolve"; id: string }[];
}

export interface TodayAnswer {
  items: TodayItem[];
  /** The sources that could not be read, in plain words (never shown as "nothing pending"). */
  unreadable: string[];
}

const RANK: Record<TodaySeverity, number> = { urgent: 0, attention: 1, routine: 2 };

export function sortToday(items: TodayItem[]): TodayItem[] {
  const time = (item: TodayItem) =>
    item.since ? new Date(item.since).getTime() : Number.POSITIVE_INFINITY;
  return [...items].sort((a, b) => RANK[a.severity] - RANK[b.severity] || time(a) - time(b));
}

export function waitingFor(since: string, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(since).getTime()) / 60_000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  return `há ${days} ${days === 1 ? "dia" : "dias"}`;
}

/** A withdrawal of a renewal (E55) reads apart from one of the purchase, so the team knows
 *  which payment to refund. */
export function refundTitle(kind: string | undefined, subdomain: string | null): string {
  const base = kind === "renewal" ? "Desistência da renovação" : "Desistência";
  return subdomain ? `${base} · ${subdomain}` : base;
}

export function refundContext(amountCents: number): string {
  return `${formatBRL(Math.round(amountCents) / 100)} a devolver no provedor de pagamento. Depois, registre na página do site.`;
}

export interface FailedPayment {
  id: string;
  site_id: string | null;
  created_at: string;
}

/**
 * Failed payments worth the team's look: one line per site (the newest attempt), none for a
 * site that paid afterwards or no longer exists (payments.site_id is set null on deletion).
 */
export function unpaidFailures(rows: FailedPayment[], paidSites: Set<string>): FailedPayment[] {
  const newest = new Map<string, FailedPayment>();
  for (const row of rows) {
    if (!row.site_id || paidSites.has(row.site_id)) continue;
    const kept = newest.get(row.site_id);
    if (!kept || row.created_at > kept.created_at) newest.set(row.site_id, row);
  }
  return [...newest.values()];
}

/**
 * Services near or past a limit (E52 PR 4): one line per metric whose fresh value is at 80% or
 * more of its limit. A stale or missing value never alerts. The AI's spend has its own line
 * ("budget"), so the AI service is left out here.
 */
export function serviceAlerts(services: ServiceView[]): TodayItem[] {
  const items: TodayItem[] = [];
  for (const service of services) {
    if (service.id === "ai") continue;
    for (const metric of service.metrics) {
      if (metric.stale || metric.value === null) continue;
      if (metric.level !== "alert" && metric.level !== "over") continue;
      items.push({
        kind: "service",
        id: `service-${service.id}-${metric.key}`,
        title: `${service.name}: ${metric.label} ${metric.level === "over" ? "no limite" : "perto do limite"}`,
        context: usageShare(metric.value, metric.limit, metric.unit),
        since: null,
        severity: metric.level === "over" ? "urgent" : "attention",
        href: "/admin/servicos",
      });
    }
  }
  return items;
}

export interface DisputedPayment {
  id: string;
  site_id: string | null;
  amount_cents: number;
  disputed_at: string;
  subdomain: string | null;
  /** How the dispute ended (E53 PR 4); null while it is open. */
  dispute_status?: string | null;
}

/** A dispute (chargeback) opened at Stripe (E53 PR 2): urgent, Stripe sets a deadline to answer. */
export function disputeItem(row: DisputedPayment): TodayItem {
  if (row.dispute_status === "lost") {
    return {
      kind: "dispute",
      id: `dispute-${row.id}`,
      title: `Disputa perdida na Stripe${row.subdomain ? ` · ${row.subdomain}` : ""}`,
      context: `${formatBRL(Math.round(row.amount_cents) / 100)} voltaram ao cliente pelo banco. Decida sobre o site (tirar do ar, motivo "pagamento").`,
      since: row.disputed_at,
      severity: "attention",
      href: row.site_id ? `/admin/sites/${row.site_id}` : "/admin",
    };
  }
  return {
    kind: "dispute",
    id: `dispute-${row.id}`,
    title: `Disputa aberta na Stripe${row.subdomain ? ` · ${row.subdomain}` : ""}`,
    context: `${formatBRL(Math.round(row.amount_cents) / 100)} contestados pelo cliente no banco. Responda no painel da Stripe dentro do prazo dela.`,
    since: row.disputed_at,
    severity: "urgent",
    href: row.site_id ? `/admin/sites/${row.site_id}` : "/admin",
  };
}

export interface ReconcileFinding {
  id: string;
  problem: string;
  found_at: string;
  site_id: string | null;
  subdomain: string | null;
  amount_cents: number;
}

const RECONCILE_PROBLEMS: Record<string, string> = {
  paid_not_recorded:
    "está pago na Stripe, mas aberto aqui (o aviso da Stripe se perdeu). Reenvie o evento pelo painel da Stripe.",
  refund_not_recorded:
    "foi reembolsado na Stripe, mas segue pago aqui. Reenvie o evento charge.refunded pelo painel da Stripe.",
  refund_missing:
    "está devolvido aqui, mas a Stripe não mostra o reembolso inteiro (um reembolso que falhou?). Confira no painel da Stripe antes de qualquer nova devolução.",
  partial_refund:
    "teve um reembolso parcial na Stripe e segue pago aqui. Confira no painel da Stripe o que foi devolvido.",
  amount_mismatch: "tem um valor diferente do que a Stripe cobrou. Confira o pagamento.",
};

/** A difference the daily reconciliation found between the payments and Stripe (E53 PR 4). */
export function reconcileItem(row: ReconcileFinding): TodayItem {
  const amount = formatBRL(Math.round(row.amount_cents) / 100);
  return {
    kind: "reconcile",
    id: `reconcile-${row.id}`,
    title: `Pagamento diferente da Stripe${row.subdomain ? ` · ${row.subdomain}` : ""}`,
    context: `O pagamento de ${amount} ${RECONCILE_PROBLEMS[row.problem] ?? `não bate com a Stripe (${row.problem}).`}`,
    since: row.found_at,
    severity: "urgent",
    href: row.site_id ? `/admin/sites/${row.site_id}` : "/admin/receita",
  };
}

const STRIPE_PROBLEMS: Record<string, string> = {
  amount_mismatch: "O valor ou a moeda não bate com o pagamento: nada foi confirmado.",
  reference_mismatch: "A sessão não aponta para um pagamento nosso: nada foi confirmado.",
  mode_mismatch: "O evento é do outro modo da Stripe (teste ou real) que a chave: ignorado.",
  unknown_payment: "Não achamos o pagamento deste evento.",
  not_pending:
    "Chegou dinheiro para um pagamento que não está mais aberto: confira e reembolse se for o caso.",
  partial_refund: "Reembolso parcial: o pagamento continua pago. Confira na Stripe.",
  not_paid: "A Stripe avisou sucesso, mas a sessão não está paga.",
  processing_failed: "O processamento falhou; a Stripe vai tentar de novo.",
  duplicate_payment:
    "Pagamento em dobro para o mesmo site: reembolse um deles na Stripe e registre na página do site.",
  paid_not_publishing:
    "O cliente pagou, mas o site não pôde ir para o ar. Abra o site e decida: publicar ou reembolsar.",
  renewal_site_unavailable:
    "O cliente pagou a renovação de um site que a equipe tirou do ar. Abra o site e decida: reembolsar ou manter para quando ele voltar.",
};

/** Problems that mean money taken without what it paid for: urgent. */
const URGENT_PROBLEMS = new Set([
  "duplicate_payment",
  "paid_not_publishing",
  "not_pending",
  "renewal_site_unavailable",
]);
/** Stripe retries a failed delivery for up to 3 days in live mode, then stops. */
const STRIPE_RETRY_MS = 3 * 86_400_000;

export interface StripeEventRow {
  event_id: string;
  type: string;
  error: string;
  received_at: string;
}

/** A Stripe event the webhook could not apply cleanly (E53 PR 2). */
export function stripeEventItem(row: StripeEventRow, now: Date = new Date()): TodayItem {
  const gaveUp =
    row.error === "processing_failed" &&
    now.getTime() - new Date(row.received_at).getTime() > STRIPE_RETRY_MS;
  const why = gaveUp
    ? "O processamento falhou e a Stripe parou de tentar: reenvie o evento pelo painel da Stripe."
    : (STRIPE_PROBLEMS[row.error] ?? `Problema: ${row.error}.`);
  return {
    kind: "stripe_event",
    id: `stripe-${row.event_id}`,
    title: `Evento da Stripe não aplicado (${row.type})`,
    context: `${why} Evento ${row.event_id}.`,
    since: row.received_at,
    severity: gaveUp || URGENT_PROBLEMS.has(row.error) ? "urgent" : "attention",
    href: "/admin/receita",
  };
}

/**
 * E54 PR 3: the managed domains' routine stopped (Trigger.dev every 15 minutes) while orders
 * wait: urgent, a paid domain would not move. Nothing while no order waits.
 */
export function routineStaleItem(
  run: { lastOkAt: string | null; openOrders: number },
  now: Date = new Date(),
): TodayItem | null {
  const limit = domainsConfig.routineStaleMinutes;
  if (run.openOrders <= 0) return null;
  if (run.lastOkAt && now.getTime() - new Date(run.lastOkAt).getTime() <= limit * 60_000) {
    return null;
  }
  const orders =
    run.openOrders === 1
      ? "1 pedido de domínio esperando"
      : `${run.openOrders} pedidos de domínio esperando`;
  return {
    kind: "routine",
    id: "routine-domain_orders",
    title: "Rotina de domínios parada",
    context: `${orders}. A rotina não roda há mais de ${limit} minutos: confira a tarefa domain-orders no Trigger.dev.`,
    since: run.lastOkAt,
    severity: "urgent",
    href: "/admin/dominios",
  };
}
