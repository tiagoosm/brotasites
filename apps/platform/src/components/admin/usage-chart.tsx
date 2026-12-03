"use client";

import { useState } from "react";
import type { MetricUnit } from "@/config/services";
import { shortDay } from "@/lib/admin/format";
import { formatUsage } from "@/lib/admin/usage-format";

// The panel's one chart pattern (E52, dataviz skill): daily bars on one baseline, one hue (the
// platform's leaf), 2 px gaps, rounded tops. A day without a collection draws nothing (a gap, not
// a zero). Hover or focus shows that day's value; the "Ver valores" table carries every value
// without a pointer, and the chart itself is described by its aria-label.

const WIDTH = 600;
const HEIGHT = 96;
const GAP = 2;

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
  const [active, setActive] = useState<number | null>(null);
  const known = series.filter((point) => point.value !== null);
  if (known.length === 0) return null;
  const max = Math.max(...known.map((point) => point.value ?? 0), 0);
  const scale = max > 0 ? max : 1;
  const step = WIDTH / series.length;
  const bar = Math.max(1, step - GAP);
  const first = series[0]?.day ?? "";
  const last = series[series.length - 1]?.day ?? "";
  const point = active === null ? null : series[active];
  const summary = `${label}, ${series.length} dias de ${shortDay(first)} a ${shortDay(last)}: maior valor ${formatUsage(max, unit)}${limit ? `, limite ${formatUsage(limit, unit)}` : ""}.`;

  function pick(clientX: number, rect: DOMRect) {
    const index = Math.floor(((clientX - rect.left) / rect.width) * series.length);
    setActive(Math.min(series.length - 1, Math.max(0, index)));
  }

  return (
    <figure className="grid gap-1">
      <p className="min-h-5 text-[0.8125rem] text-ink-soft" aria-live="polite">
        {point ? (
          <>
            <strong className="font-semibold text-ink">{formatUsage(point.value, unit)}</strong> em{" "}
            {shortDay(point.day)}
          </>
        ) : (
          "Passe o cursor nas barras para ver cada dia."
        )}
      </p>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={summary}
        className="h-24 w-full touch-none text-leaf"
        onPointerMove={(event) => pick(event.clientX, event.currentTarget.getBoundingClientRect())}
        onPointerLeave={() => setActive(null)}
      >
        <line x1={0} x2={WIDTH} y1={HEIGHT - 0.5} y2={HEIGHT - 0.5} className="stroke-line" />
        {series.map((day, index) => {
          if (day.value === null) return null;
          // A real zero is a short gray mark on the baseline, so it never looks like a missing day.
          if (day.value <= 0) {
            return (
              <rect
                key={day.day}
                x={index * step + GAP / 2}
                y={HEIGHT - 3}
                width={bar}
                height={3}
                rx={1}
                className="fill-ink-soft"
                opacity={active === null || active === index ? 1 : 0.55}
              />
            );
          }
          const h = Math.max(2, (day.value / scale) * (HEIGHT - 4));
          return (
            <rect
              key={day.day}
              x={index * step + GAP / 2}
              y={HEIGHT - h}
              width={bar}
              height={h}
              rx={2}
              fill="currentColor"
              opacity={active === null || active === index ? 1 : 0.55}
            />
          );
        })}
      </svg>
      <div className="flex justify-between text-[0.75rem] text-ink-soft" aria-hidden="true">
        <span>{shortDay(first)}</span>
        <span>{shortDay(last)}</span>
      </div>
      <details className="text-[0.8125rem]">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-leaf-deep">
          Ver valores
        </summary>
        <table className="mt-2 w-full max-w-sm text-left">
          <caption className="sr-only">{label}, por dia</caption>
          <thead>
            <tr className="text-ink-soft">
              <th scope="col" className="py-1 font-medium">
                Dia
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Valor
              </th>
            </tr>
          </thead>
          <tbody>
            {[...series].reverse().map((day) => (
              <tr key={day.day} className="border-t border-line">
                <th scope="row" className="py-1 font-normal">
                  {shortDay(day.day)}
                </th>
                <td className="py-1 text-right tabular-nums">{formatUsage(day.value, unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
