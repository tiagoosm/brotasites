import { Card } from "@/components/admin/ui";
import { UsageChart } from "@/components/admin/usage-chart";
import { ALERT_RATIO, type ServiceId } from "@/config/services";
import { formatBrlEstimate, formatUsd, shortDay } from "@/lib/admin/format";
import type { ServiceMetricView, ServiceView, UsageLevel } from "@/lib/admin/services";
import { missingText, usageShare } from "@/lib/admin/usage-format";

// One service on the "Serviços" page (E52 PR 3): a meter list, one row per metric (name, bar,
// figure), the bar's color carrying the level (leaf, pollen from 80 %, red from 100 %) with the
// level also written in words; then the 30-day chart and the cost.

const fill: Record<UsageLevel, string> = {
  ok: "bg-leaf",
  alert: "bg-pollen",
  over: "bg-destructive",
  none: "bg-leaf",
};
const levelText: Partial<Record<UsageLevel, string>> = {
  alert: "Perto do limite",
  over: "No limite ou acima",
};
const periodText = { day: "por dia", month: "no mês", now: "agora" } as const;

function checkedText(day: string | null, toVerify: boolean): string | null {
  // A service read only from the platform's own data (domains, payments) has no plan limit.
  if (!day) return toVerify ? "Limites a verificar" : null;
  const [year, month, date] = day.split("-");
  return `Limites e preços conferidos em ${date}/${month}/${year}`;
}

function QualityTag({ metric }: { metric: ServiceMetricView }) {
  const text = metric.quality ?? "sem dados";
  return (
    <span className="rounded-full border border-line px-2 py-0.5 text-[0.75rem] text-ink-soft">
      {text}
    </span>
  );
}

/** The gauge of a limit; the figure and the level next to it say the same in words. */
export function Meter({
  value,
  limit,
  level,
}: {
  value: number;
  limit: number;
  level: UsageLevel;
}) {
  const ratio = Math.min(1, value / limit);
  return (
    <div className="relative h-2 w-full overflow-hidden rounded-full bg-line" aria-hidden="true">
      <div className={`h-full rounded-full ${fill[level]}`} style={{ width: `${ratio * 100}%` }} />
      <div
        className="absolute top-0 h-full w-0.5 bg-ink/60"
        style={{ left: `${ALERT_RATIO * 100}%` }}
      />
    </div>
  );
}

function MetricRow({ metric, service }: { metric: ServiceMetricView; service: ServiceId }) {
  const status = levelText[metric.level];
  return (
    <li className="grid gap-2 border-t border-line pt-4 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-[0.9375rem] font-semibold">
          {metric.label}{" "}
          <span className="font-normal text-ink-soft">({periodText[metric.period]})</span>
        </h3>
        <QualityTag metric={metric} />
      </div>
      {metric.value === null ? (
        <p className="text-[0.9375rem] text-ink-soft">
          {missingText(metric.missingReason ?? "no_data", service)}
        </p>
      ) : (
        <>
          <p className="text-[0.9375rem] tabular-nums">
            {usageShare(metric.value, metric.limit, metric.unit)}
            {status && (
              <strong
                className={`ml-2 font-semibold ${metric.level === "over" ? "text-destructive" : "text-ink"}`}
              >
                {status}
              </strong>
            )}
          </p>
          <p className="text-[0.8125rem] text-ink-soft">
            {metric.stale && metric.missingReason
              ? `${missingText(metric.missingReason, service)} Último valor lido em ${shortDay(metric.asOf ?? "")}.`
              : metric.stale
                ? `Valor de ${shortDay(metric.asOf ?? "")}: sem coleta recente.`
                : `Lido em ${shortDay(metric.asOf ?? "")}.`}
          </p>
          {!metric.stale && metric.limit !== null && metric.limit > 0 && (
            <Meter value={metric.value} limit={metric.limit} level={metric.level} />
          )}
          {metric.costUsd !== null && metric.unit !== "usd" && (
            <p className="text-[0.8125rem] text-ink-soft">
              Custo além do gratuito (estimado): {formatUsd(metric.costUsd)}{" "}
              {formatBrlEstimate(metric.costUsd)}
            </p>
          )}
          {metric.unit === "usd" && (
            <p className="text-[0.8125rem] text-ink-soft">{formatBrlEstimate(metric.value)}</p>
          )}
          <UsageChart
            label={metric.label}
            unit={metric.unit}
            series={metric.series}
            limit={metric.limit}
          />
        </>
      )}
    </li>
  );
}

export function ServiceCard({ service }: { service: ServiceView }) {
  const checked = checkedText(
    service.checkedOn,
    service.metrics.some((metric) => metric.toVerify),
  );
  return (
    <Card as="section" className="grid content-start gap-4" labelledBy={`servico-${service.id}`}>
      <header className="grid gap-1">
        <h2 id={`servico-${service.id}`} className="font-display text-[1.5rem] leading-tight">
          {service.name}
        </h2>
        <p className="text-[0.8125rem] text-ink-soft">
          Plano: {service.plan}.{checked ? ` ${checked}.` : ""}
        </p>
      </header>
      <ul className="grid gap-4">
        {service.metrics.map((metric) => (
          <MetricRow key={metric.key} metric={metric} service={service.id} />
        ))}
      </ul>
    </Card>
  );
}
