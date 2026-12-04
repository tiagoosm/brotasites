import { ALERT_RATIO, type ServiceId, services } from "@/config/services";

// Pure rules of the "Serviços" page (E52 PR 3): where a value stands against its limit, what
// passing it would cost, and one point per day for the 30-day chart (a missing day is a gap,
// never a zero).

export type Quality = "real" | "estimado";
export type UsageLevel = "ok" | "alert" | "over" | "none";

export interface UsageSnapshot {
  service: ServiceId;
  metric: string;
  /** YYYY-MM-DD, São Paulo date of the collection. */
  day: string;
  value: number;
  limit: number | null;
  costUsd: number | null;
  quality: Quality;
}

export type MissingReason = "not_configured" | "unreadable" | "to_verify" | "no_data";

/** A collection that could not read a metric (saved, so the page never shows an old value as current). */
export interface UsageGap {
  service: ServiceId;
  metric: string;
  day: string;
  reason: "not_configured" | "unreadable";
}

export interface ServiceMetricView {
  key: string;
  label: string;
  unit: "usd" | "bytes" | "count";
  period: "day" | "month" | "now";
  value: number | null;
  /** The day the value is from (a collection can be days old). */
  asOf: string | null;
  /** The value is not current: too old for its period, or a newer collection could not read it. */
  stale: boolean;
  limit: number | null;
  level: UsageLevel;
  costUsd: number | null;
  quality: Quality | null;
  toVerify: boolean;
  missingReason: MissingReason | null;
  series: Array<{ day: string; value: number | null }>;
}

export interface ServiceView {
  id: ServiceId;
  name: string;
  plan: string;
  checkedOn: string | null;
  metrics: ServiceMetricView[];
}

export interface ServicesAnswer {
  services: ServiceView[];
  collectedAt: string | null;
  days: number;
}

export function usageLevel(value: number, limit: number | null): UsageLevel {
  if (limit === null || limit <= 0) return "none";
  const ratio = value / limit;
  if (ratio >= 1) return "over";
  if (ratio >= ALERT_RATIO) return "alert";
  return "ok";
}

export function overageUsd(
  value: number,
  limit: number | null,
  perUnit: number | null,
): number | null {
  if (limit === null || perUnit === null) return null;
  return Math.max(0, value - limit) * perUnit;
}

function shiftDay(day: string, offset: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function seriesFor(
  rows: UsageSnapshot[],
  metric: string,
  days: number,
  today: string,
): Array<{ day: string; value: number | null }> {
  const byDay = new Map<string, number>();
  for (const row of rows) if (row.metric === metric) byDay.set(row.day, row.value);
  return Array.from({ length: days }, (_, index) => {
    const day = shiftDay(today, index - days + 1);
    return { day, value: byDay.get(day) ?? null };
  });
}

/** Today's date in São Paulo (YYYY-MM-DD): the day a collection is filed under. */
export function saoPauloDay(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(at);
}

/** "Atualizar agora" waits this long after the last collection (each run calls Cloudflare). */
export const REFRESH_WAIT_MS = 5 * 60_000;

export function tooSoon(lastCollectedAt: string | null, now: number = Date.now()): boolean {
  if (!lastCollectedAt) return false;
  return now - Date.parse(lastCollectedAt) < REFRESH_WAIT_MS;
}

/**
 * The page's view: every configured metric, its newest value (with the day it is from), level,
 * cost and the series. A metric without rows has no value and says why: a missing setting, a
 * value still to verify, or no collection yet. Never 0.
 */
function isStale(period: "day" | "month" | "now", asOf: string, today: string): boolean {
  if (period === "month") return asOf.slice(0, 7) !== today.slice(0, 7);
  // A daily value can be yesterday's (Cloudflare counts whole UTC days); a size, two days old.
  return asOf < shiftDay(today, period === "day" ? -1 : -2);
}

export function servicesView(input: {
  rows: UsageSnapshot[];
  gaps?: UsageGap[];
  today: string;
  days: number;
  aiDailyBudgetUsd: number;
  notConfigured: string[];
}): ServiceView[] {
  return services.map((service) => ({
    id: service.id,
    name: service.name,
    plan: service.plan,
    checkedOn: service.checkedOn,
    metrics: service.metrics.map((metric): ServiceMetricView => {
      const rows = input.rows.filter(
        (row) => row.service === service.id && row.metric === metric.key,
      );
      const latest = rows.reduce<UsageSnapshot | null>(
        (best, row) => (!best || row.day > best.day ? row : best),
        null,
      );
      const gap = (input.gaps ?? [])
        .filter((item) => item.service === service.id && item.metric === metric.key)
        .reduce<UsageGap | null>(
          (best, item) => (!best || item.day > best.day ? item : best),
          null,
        );
      const newerGap = gap && (!latest || gap.day >= latest.day) ? gap : null;
      const stale = latest
        ? newerGap !== null || isStale(metric.period, latest.day, input.today)
        : false;
      const configuredLimit =
        metric.limitFrom === "aiBudget" ? input.aiDailyBudgetUsd : metric.limit;
      const limit = latest?.limit ?? configuredLimit;
      let missingReason: MissingReason | null = null;
      if (newerGap) missingReason = newerGap.reason;
      else if (!latest) {
        if (metric.needs && input.notConfigured.includes(metric.needs))
          missingReason = "not_configured";
        else if (metric.toVerify) missingReason = "to_verify";
        else missingReason = "no_data";
      }
      return {
        key: metric.key,
        label: metric.label,
        unit: metric.unit,
        period: metric.period,
        value: latest?.value ?? null,
        asOf: latest?.day ?? null,
        stale,
        limit,
        level: latest && !stale ? usageLevel(latest.value, limit) : "none",
        costUsd: latest?.costUsd ?? null,
        quality: latest?.quality ?? null,
        toVerify: metric.toVerify === true,
        missingReason,
        series: seriesFor(rows, metric.key, input.days, input.today),
      };
    }),
  }));
}
