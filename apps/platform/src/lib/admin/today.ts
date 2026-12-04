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
  | "suspended"
  | "service"
  | "review";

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
 * more of its limit. A stale or missing value never alerts. The AI budget has its own line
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
