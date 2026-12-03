import { aiBudget } from "@/lib/admin/budget";
import type { ServiceCollector, UsageReaders } from "./types";

// AI spend as the jobs record it (`ai_spend`, one row per day with a call): today's against the
// daily budget, and the calendar month's. Both are real: they are what the calls cost.

export function aiCollector(
  readers: Pick<UsageReaders, "aiSpend">,
  budget: { dailyBudgetUsd: number } = aiBudget(),
): ServiceCollector {
  return {
    id: "ai",
    async collect(day) {
      const rows = await readers.aiSpend(`${day.slice(0, 7)}-01`, day);
      const today = rows.find((row) => row.day === day)?.usd ?? 0;
      const month = rows.reduce((sum, row) => sum + row.usd, 0);
      return {
        service: "ai",
        missing: [],
        snapshots: [
          {
            service: "ai",
            metric: "spend_today",
            day,
            value: today,
            limit: budget.dailyBudgetUsd,
            costUsd: today,
            quality: "real",
          },
          {
            service: "ai",
            metric: "spend_month",
            day,
            value: month,
            limit: null,
            costUsd: month,
            quality: "real",
          },
        ],
      };
    },
  };
}
