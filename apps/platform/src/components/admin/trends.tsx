"use client";

import { useCallback, useEffect, useState } from "react";
import { adminGet } from "@/lib/admin/client";
import {
  parsePeriod,
  type TrendPeriod,
  type TrendSeries,
  type TrendsAnswer,
} from "@/lib/admin/trends";
import { BarChart } from "./bar-chart";
import { Card } from "./ui";

// E52 PR 5: what "Receita e lucro", "Qualidade" and the funnel's trends share: the period
// switch (kept in the address, so a reload or a shared link keeps it), the reading of the
// trends route, and one card per series (the current period's value, real or estimated, and
// the chart). A series that could not be read says so; it is never drawn as zeros.

export const PERIODS: Array<{ id: TrendPeriod; label: string; current: string }> = [
  { id: "dia", label: "Dia", current: "Hoje" },
  { id: "semana", label: "Semana", current: "Nesta semana" },
  { id: "mes", label: "Mês", current: "Neste mês" },
];

export function currentLabel(period: TrendPeriod): string {
  return PERIODS.find((item) => item.id === period)?.current ?? "Hoje";
}

export const useTrends = () => usePeriodData<TrendsAnswer>("/api/admin/trends");

/** The chosen period and what a route answers for it. */
export function usePeriodData<T>(route: string) {
  const [period, setPeriod] = useState<TrendPeriod | null>(null);
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPeriod(parsePeriod(new URLSearchParams(window.location.search).get("periodo")));
  }, []);

  const [attempt, setAttempt] = useState(0);
  const load = useCallback(() => setAttempt((count) => count + 1), []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` re-runs the reading on "Tentar de novo"
  useEffect(() => {
    if (!period) return;
    // A late answer for a period no longer chosen is dropped, never shown under the new one.
    let current = true;
    setError(null);
    setData(null);
    adminGet<T>(`${route}?periodo=${period}`).then(
      (answer) => current && setData(answer),
      (caught: Error) => current && setError(caught.message),
    );
    return () => {
      current = false;
    };
  }, [route, period, attempt]);

  const choose = useCallback((next: TrendPeriod) => {
    const url = new URL(window.location.href);
    url.searchParams.set("periodo", next);
    window.history.replaceState(null, "", url);
    setPeriod(next);
  }, []);

  return { period: period ?? "dia", data, error, load, choose };
}

export function PeriodSwitch({
  period,
  onChange,
}: {
  period: TrendPeriod;
  onChange: (period: TrendPeriod) => void;
}) {
  return (
    <fieldset className="flex gap-1 rounded-xl border border-line bg-card p-1">
      <legend className="sr-only">Ver por</legend>
      {PERIODS.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={item.id === period}
          onClick={() => onChange(item.id)}
          className="min-h-11 min-w-16 rounded-lg px-3 text-[0.9375rem] font-semibold text-ink-soft transition-colors hover:text-ink aria-pressed:bg-leaf-wash aria-pressed:text-leaf-deep"
        >
          {item.label}
        </button>
      ))}
    </fieldset>
  );
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const usd = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});
const count = new Intl.NumberFormat("pt-BR");
const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

export const formats = {
  brl: (value: number | null) => (value === null ? "sem dados" : brl.format(value)),
  usd: (value: number | null) => (value === null ? "sem dados" : usd.format(value)),
  count: (value: number | null) => (value === null ? "sem dados" : count.format(value)),
  hours: (value: number | null) => (value === null ? "sem dados" : `${decimal.format(value)} h`),
};

/** The current period's value: the last bucket. */
export function latest(series: TrendSeries | null): number | null {
  return series ? (series.values[series.values.length - 1] ?? null) : null;
}

export function QualityTag({ quality }: { quality: "real" | "estimado" }) {
  return (
    <span className="rounded-full border border-line px-2 py-0.5 text-[0.75rem] font-semibold text-ink-soft">
      {quality === "real" ? "real" : "estimado"}
    </span>
  );
}

export function TrendCard({
  id,
  title,
  series,
  format,
  data,
  note,
  missing,
  empty = "Nada neste período.",
  signed = false,
  shape,
}: {
  id: string;
  title: string;
  series: TrendSeries | null;
  format: (value: number | null) => string;
  data: Pick<TrendsAnswer, "period" | "buckets">;
  note?: string;
  /** Shown instead of the chart when the series does not exist yet (no real payments). */
  missing?: string;
  /** Shown when the source was read but nothing happened in any period. */
  empty?: string;
  /** A value below zero is a loss (profit only), said in words. */
  signed?: boolean;
  /** A line for how something evolves (sites started); bars for money. */
  shape?: "bars" | "line";
}) {
  const headingId = `trend-${id}`;
  const value = latest(series);
  const unread = series?.unreadable === true;
  const nothing = !unread && series?.values.every((item) => item === null);
  return (
    <Card as="section" labelledBy={headingId} className="grid content-start gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={headingId} className="font-semibold">
          {title}
        </h2>
        {series && !unread && <QualityTag quality={series.quality} />}
      </div>
      {!series ? (
        <p className="text-[0.9375rem] text-ink-soft">{missing ?? "Sem dados ainda."}</p>
      ) : unread ? (
        <p className="text-[0.9375rem] text-ink-soft">
          Não deu para ler estes dados agora. Tente de novo em instantes.
        </p>
      ) : nothing ? (
        <p className="text-[0.9375rem] text-ink-soft">{empty}</p>
      ) : (
        <>
          <p>
            <span className="text-[0.8125rem] text-ink-soft">{currentLabel(data.period)}: </span>
            <strong className="text-[1.5rem] font-semibold tabular-nums">{format(value)}</strong>
            {signed && value !== null && value < 0 && (
              <span className="ml-2 text-[0.9375rem] font-semibold text-chart-loss">prejuízo</span>
            )}
          </p>
          <BarChart
            label={title}
            points={data.buckets.map((bucket, index) => ({
              key: bucket.key,
              label: bucket.label,
              value: series.values[index] ?? null,
            }))}
            format={format}
            bucketWord={data.period}
            signed={signed}
            shape={shape}
          />
        </>
      )}
      {note && <p className="text-[0.8125rem] text-ink-soft">{note}</p>}
    </Card>
  );
}

export function Unreadable({ data }: { data: TrendsAnswer }) {
  if (data.unreadable.length === 0) return null;
  return (
    <p role="status" className="text-[0.9375rem]">
      Não deu para ler: {data.unreadable.join(", ")}. O resto está atualizado.
    </p>
  );
}
