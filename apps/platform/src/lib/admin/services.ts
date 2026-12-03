import { ALERT_RATIO, type ServiceId } from "@/config/services";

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

export interface ServiceMetricView {
  key: string;
  label: string;
  unit: "usd" | "bytes" | "count";
  period: "day" | "month" | "now";
  value: number | null;
  limit: number | null;
  level: UsageLevel;
  costUsd: number | null;
  quality: Quality | null;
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
