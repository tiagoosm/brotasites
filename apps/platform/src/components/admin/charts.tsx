"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { biggestLoss, plottable, scaleFor } from "@/lib/admin/chart-scale";
import { formatCount, formatPercent, passRate } from "@/lib/admin/format";
import { cn } from "@/lib/utils";
import { PLOT_WIDTH, Plot, Readout, Values, yOf } from "./plot";

// The panel's other charts (dataviz skill): parts over time, a ranking, a whole in two parts and
// a funnel. Colour names a category and never carries it alone: there is a legend, the value is
// written, or both.

/** The categories' colours, always in this order (globals.css). */
const FILLS = ["fill-leaf", "fill-chart-2", "fill-chart-3", "fill-chart-4"];
const BACKGROUNDS = ["bg-leaf", "bg-chart-2", "bg-chart-3", "bg-chart-4"];

export interface StackPoint {
  key: string;
  label: string;
  /** One value per part, in the parts' order. */
  values: number[];
}

export function StackedBars({
  label,
  parts,
  points,
  format,
}: {
  label: string;
  /** Up to four. */
  parts: string[];
  points: StackPoint[];
  format: (value: number) => string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const totals = points.map((point) => point.values.reduce((sum, value) => sum + value, 0));
  const shown = parts.map((_, index) => points.some((point) => (point.values[index] ?? 0) > 0));
  if (!plottable(totals)) {
    const only = totals.findIndex((total) => total > 0);
    return (
      <p className="text-[0.9375rem] text-ink-soft">
        {only >= 0 ? (
          <>
            <strong className="font-semibold text-ink">{format(totals[only] ?? 0)}</strong> em{" "}
            {points[only]?.label}, o único dia com gasto. O gráfico aparece a partir de dois dias.
          </>
        ) : (
          `Nada nos últimos ${points.length} dias.`
        )}
      </p>
    );
  }
  const scale = scaleFor(totals);
  const step = PLOT_WIDTH / points.length;
  const point = active === null ? null : points[active];
  return (
    <figure className="grid gap-1">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem]">
        {parts.map(
          (part, index) =>
            shown[index] && (
              <li key={part} className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={cn("size-2.5 rounded-xs", BACKGROUNDS[index])}
                />
                {part}
              </li>
            ),
        )}
      </ul>
      <Readout>
        {point ? (
          <>
            <strong className="font-semibold text-ink">{format(totals[active ?? 0] ?? 0)}</strong>{" "}
            em {point.label}
            {parts.map((part, index) =>
              (point.values[index] ?? 0) > 0 ? (
                <Fragment key={part}>
                  {" · "}
                  {part} {format(point.values[index] ?? 0)}
                </Fragment>
              ) : null,
            )}
          </>
        ) : (
          "Toque ou passe o cursor nas barras para ver cada dia."
        )}
      </Readout>
      <Plot
        summary={`${label}, ${points.length} dias de ${points[0]?.label} a ${points[points.length - 1]?.label}: maior dia ${format(Math.max(...totals))}.`}
        scale={scale}
        labels={points.map((item) => item.label)}
        format={format}
        onPick={setActive}
      >
        {points.map((item, column) => {
          let base = 0;
          return (
            <g key={item.key} opacity={active === null || active === column ? 1 : 0.55}>
              {item.values.map((value, index) => {
                if (value <= 0) return null;
                const bottom = yOf(scale, base);
                base += value;
                const top = yOf(scale, base);
                return (
                  <rect
                    key={parts[index]}
                    x={column * step + 1}
                    y={top}
                    width={Math.max(1, step - 2)}
                    // 2 px of the card between two parts.
                    height={Math.max(1, bottom - top - (base > value ? 2 : 0))}
                    rx={2}
                    className={FILLS[index]}
                  />
                );
              })}
            </g>
          );
        })}
      </Plot>
      <Values>
        <table className="w-full text-left">
          <caption className="sr-only">{label}, por dia</caption>
          <thead>
            <tr className="text-ink-soft">
              <th scope="col" className="py-1 pr-3 font-medium">
                Dia
              </th>
              {parts.map(
                (part, index) =>
                  shown[index] && (
                    <th key={part} scope="col" className="py-1 pr-3 text-right font-medium">
                      {part}
                    </th>
                  ),
              )}
              <th scope="col" className="py-1 text-right font-medium">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {points
              .map((item, index) => ({ item, total: totals[index] ?? 0 }))
              .filter((row) => row.total > 0)
              .reverse()
              .map(({ item, total }) => (
                <tr key={item.key} className="border-t border-line tabular-nums">
                  <th scope="row" className="py-1 pr-3 font-normal">
                    {item.label}
                  </th>
                  {item.values.map(
                    (value, index) =>
                      shown[index] && (
                        <td key={parts[index]} className="py-1 pr-3 text-right">
                          {format(value)}
                        </td>
                      ),
                  )}
                  <td className="py-1 text-right font-semibold">{format(total)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </Values>
    </figure>
  );
}

export interface RankItem {
  key: string;
  label: string;
  value: number;
  /** A second fact on the item's line ("12 chamadas"). */
  note?: string;
  href?: string;
}

/** One horizontal bar against the largest of its list; the value beside it says the same. */
export function RankBar({ value, largest }: { value: number; largest: number }) {
  return (
    <div aria-hidden="true" className="h-2">
      {value > 0 && (
        <div
          className="h-full min-w-0.5 rounded-r-sm bg-leaf"
          style={{ width: `${(value / largest) * 100}%` }}
        />
      )}
    </div>
  );
}

/** Horizontal bars, from the largest down: the value and its share are written on each one. */
export function RankBars({
  label,
  items,
  format,
  empty,
  share = true,
}: {
  label: string;
  items: RankItem[];
  format: (value: number) => string;
  empty: string;
  /** Off when the items overlap (one person on several pages): their sum is not a whole. */
  share?: boolean;
}) {
  const rows = [...items].sort((a, b) => b.value - a.value);
  const largest = Math.max(0, ...rows.map((row) => row.value));
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const heading = <p className="text-[0.9375rem] font-semibold">{label}</p>;
  if (rows.length === 0) {
    return (
      <div className="grid gap-3">
        {heading}
        <p className="text-[0.9375rem] text-ink-soft">{empty}</p>
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      {heading}
      <ol aria-label={label} className="grid gap-3">
        {rows.map((row) => (
          <li key={row.key} className="grid gap-1">
            <div className="flex items-baseline justify-between gap-3 text-[0.9375rem]">
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {row.href ? (
                  <Link
                    href={row.href}
                    className="touch-target font-semibold text-leaf-deep underline underline-offset-4"
                  >
                    {row.label}
                  </Link>
                ) : (
                  row.label
                )}
                {row.note && <span className="text-[0.8125rem] text-ink-soft"> · {row.note}</span>}
              </span>
              <span className="shrink-0 tabular-nums">
                <strong className="font-semibold">{format(row.value)}</strong>
                {share && rows.length > 1 && total > 0 && (
                  <span className="ml-2 text-[0.8125rem] text-ink-soft">
                    {formatPercent(row.value / total)}
                  </span>
                )}
              </span>
            </div>
            <RankBar value={row.value} largest={largest} />
          </li>
        ))}
      </ol>
    </div>
  );
}

/** One total in two parts. */
export function SplitBar({
  label,
  parts,
  format,
}: {
  label: string;
  parts: [
    { label: string; value: number; note: string },
    { label: string; value: number; note: string },
  ];
  format: (value: number) => string;
}) {
  const total = parts[0].value + parts[1].value;
  if (total <= 0) return null;
  return (
    <figure className="grid gap-3">
      <figcaption className="text-[0.9375rem] font-semibold">{label}</figcaption>
      <div aria-hidden="true" className="flex h-4 gap-0.5">
        {parts.map(
          (part, index) =>
            part.value > 0 && (
              <div
                key={part.label}
                className={cn("min-w-1 rounded-sm", BACKGROUNDS[index])}
                style={{ flexGrow: part.value, flexBasis: 0 }}
              />
            ),
        )}
      </div>
      <dl className="grid gap-3 sm:grid-cols-2">
        {parts.map((part, index) => (
          <div key={part.label} className="grid gap-0.5">
            <dt className="flex items-center gap-1.5 text-[0.8125rem] text-ink-soft">
              <span aria-hidden="true" className={cn("size-2.5 rounded-xs", BACKGROUNDS[index])} />
              {part.label}
            </dt>
            <dd className="font-semibold tabular-nums">
              {format(part.value)}{" "}
              <span className="text-[0.8125rem] font-normal text-ink-soft">
                {formatPercent(part.value / total)} · {part.note}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}

/** Each step against the largest, what passed from the one before, and where most give up. */
export function FunnelBars({
  label,
  steps,
}: {
  label: string;
  steps: Array<{ key: string; label: string; value: number }>;
}) {
  // Usually the first one; an account may start more than one site.
  const largest = Math.max(0, ...steps.map((step) => step.value));
  const worst = biggestLoss(steps.map((step) => step.value));
  return (
    <ol aria-label={label} className="grid gap-3">
      {steps.map((step, index) => {
        const before = steps[index - 1]?.value ?? 0;
        return (
          <li key={step.key} className="grid gap-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[0.9375rem]">
              <span>{step.label}</span>
              <span className="tabular-nums">
                <strong className="font-semibold">{formatCount(step.value)}</strong>
                {index > 0 && (
                  <span className="ml-2 text-[0.8125rem] text-ink-soft">
                    {before > 0 ? `${passRate(before, step.value)} da etapa anterior` : "–"}
                  </span>
                )}
              </span>
            </div>
            <div aria-hidden="true" className="h-4 rounded-sm bg-leaf-wash">
              <div
                className="h-full rounded-sm bg-leaf"
                style={{ width: `${largest > 0 ? (step.value / largest) * 100 : 0}%` }}
              />
            </div>
            {index === worst && (
              <p className="text-[0.8125rem] font-semibold">
                Maior perda: {formatCount(before - step.value)}{" "}
                {before - step.value === 1 ? "não passou" : "não passaram"} daqui.
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
