import type { SupabaseClient } from "@supabase/supabase-js";
import { aiBudget } from "@/lib/admin/budget";
import {
  type ServicesAnswer,
  saoPauloDay,
  servicesView,
  type UsageGap,
  type UsageSnapshot,
} from "@/lib/admin/services";
import { missingSettings } from "./run";

// The last 30 days of snapshots, shaped per service and metric: the "Serviços" page and the
// service alerts in "Hoje" read the same view. Throws when the table cannot be read.

export const VIEW_DAYS = 30;

export async function loadServicesView(
  db: SupabaseClient,
  env: Record<string, string | undefined> = process.env,
): Promise<ServicesAnswer> {
  const today = saoPauloDay();
  const from = new Date(`${today}T12:00:00Z`);
  from.setUTCDate(from.getUTCDate() - (VIEW_DAYS - 1));
  const { data, error } = await db
    .from("service_usage_snapshots")
    .select(
      "service, metric, day, value, limit_value, cost_usd, quality, missing_reason, collected_at",
    )
    .gte("day", from.toISOString().slice(0, 10))
    // Newest first, so a cut (far above today's ~700 rows) would drop the oldest days only.
    .order("day", { ascending: false })
    .limit(5000);
  if (error) throw Object.assign(new Error("service_usage_snapshots"), { code: error.code });
  let collectedAt: string | null = null;
  const rows: UsageSnapshot[] = [];
  const gaps: UsageGap[] = [];
  for (const row of data ?? []) {
    if (!collectedAt || row.collected_at > collectedAt) collectedAt = row.collected_at;
    if (row.missing_reason) {
      gaps.push({
        service: row.service,
        metric: row.metric,
        day: row.day,
        reason: row.missing_reason,
      });
      continue;
    }
    rows.push({
      service: row.service,
      metric: row.metric,
      day: row.day,
      value: Number(row.value),
      limit: row.limit_value === null ? null : Number(row.limit_value),
      costUsd: row.cost_usd === null ? null : Number(row.cost_usd),
      quality: row.quality,
    });
  }
  return {
    services: servicesView({
      rows,
      gaps,
      today,
      days: VIEW_DAYS,
      aiDailyBudgetUsd: aiBudget(env).dailyBudgetUsd,
      notConfigured: missingSettings(env),
    }),
    collectedAt,
    days: VIEW_DAYS,
  };
}
