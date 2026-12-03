import { aiBudget } from "@/lib/admin/budget";
import type { UsageSnapshot } from "@/lib/admin/services";
import type { ServiceCollector, UsageReaders } from "./types";

// AI spend as the jobs record it (`ai_spend`, one row per São Paulo day with a call): the day's
// spend against the daily budget, and the calendar month's. Both are real: they are what the
// calls cost. Each run also rewrites yesterday with its final total, so the 30-day chart shows
// whole days, not the morning the daily run caught.

function previousDay(day: string): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export function aiCollector(
  readers: Pick<UsageReaders, "aiSpend">,
  budget: { dailyBudgetUsd: number } = aiBudget(),
): ServiceCollector {
  return {
    id: "ai",
    async collect(day) {
      const yesterday = previousDay(day);
      const rows = await readers.aiSpend(`${yesterday.slice(0, 7)}-01`, day);
      const snapshots: UsageSnapshot[] = [];
      for (const date of [yesterday, day]) {
        const spent = rows.find((row) => row.day === date)?.usd ?? 0;
        const month = rows
          .filter((row) => row.day.slice(0, 7) === date.slice(0, 7) && row.day <= date)
          .reduce((sum, row) => sum + row.usd, 0);
        snapshots.push(
          {
            service: "ai",
            metric: "spend_today",
            day: date,
            value: spent,
            limit: budget.dailyBudgetUsd,
            costUsd: spent,
            quality: "real",
          },
          {
            service: "ai",
            metric: "spend_month",
            day: date,
            value: month,
            limit: null,
            costUsd: month,
            quality: "real",
          },
        );
      }
      return { service: "ai", missing: [], snapshots };
    },
  };
}
