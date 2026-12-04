"use client";

import type { MetricUnit } from "@/config/services";
import { shortDay } from "@/lib/admin/format";
import { formatUsage } from "@/lib/admin/usage-format";
import { BarChart } from "./bar-chart";

// A service's last 30 days (E52 PR 3), drawn with the panel's one chart pattern.
export function UsageChart({
  label,
  unit,
  series,
  limit,
}: {
  label: string;
  unit: MetricUnit;
  series: Array<{ day: string; value: number | null }>;
  limit: number | null;
}) {
  return (
    <BarChart
      label={label}
      points={series.map((point) => ({
        key: point.day,
        label: shortDay(point.day),
        value: point.value,
      }))}
      format={(value) => formatUsage(value, unit)}
      limitText={limit ? `limite ${formatUsage(limit, unit)}` : null}
    />
  );
}
