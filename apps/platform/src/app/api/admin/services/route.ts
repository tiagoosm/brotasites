import { aiBudget } from "@/lib/admin/budget";
import { saoPauloDay, servicesView, type UsageGap, type UsageSnapshot } from "@/lib/admin/services";
import { requireAdmin } from "@/lib/server/admin";
import { json } from "@/lib/server/guard";
import { missingSettings } from "@/lib/server/services/run";
import { errors, fail } from "@/lib/server/session";

const DAYS = 30;

// E52 PR 3: the "Serviços" page. The last 30 days of snapshots, shaped per service and metric.
export async function GET() {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  const today = saoPauloDay();
  const from = new Date(`${today}T12:00:00Z`);
  from.setUTCDate(from.getUTCDate() - (DAYS - 1));
  const { data, error } = await admin.db
    .from("service_usage_snapshots")
    .select(
      "service, metric, day, value, limit_value, cost_usd, quality, missing_reason, collected_at",
    )
    .gte("day", from.toISOString().slice(0, 10))
    .order("day", { ascending: true })
    .limit(2000);
  if (error) {
    console.warn("api/admin/services: read_failed");
    return fail(503, errors.unavailable);
  }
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
  return json({
    services: servicesView({
      rows,
      gaps,
      today,
      days: DAYS,
      aiDailyBudgetUsd: aiBudget().dailyBudgetUsd,
      notConfigured: missingSettings(),
    }),
    collectedAt,
    days: DAYS,
  });
}
