"use client";

import { useState } from "react";
import { plottable, scaleFor } from "@/lib/admin/chart-scale";
import { cn } from "@/lib/utils";
import { PLOT_HEIGHT, PLOT_WIDTH, Plot, Readout, Values, yOf } from "./plot";

// One measure over time (E52, dataviz skill): bars, or a line with its area when there are many
// periods. One hue (the platform's leaf), 2 px gaps, a value axis that always has zero. A bucket
// without data draws nothing (a gap, not a zero); a real zero is a short gray mark. Negative
// values (a loss) go below the zero line in the validated loss hue and are said in words in the
// readout and the table. Hovering or touching shows a bucket's value; "Ver valores" carries
// every value without a pointer. With a single period of data, the number stands alone.

export interface ChartPoint {
  key: string;
  /** Short label of the bucket ("04/12", "dez/26"). */
  label: string;
  value: number | null;
}

const GAP = 2;

export function BarChart({
  label,
  points,
  format,
  limitText,
  bucketWord = "dia",
  signed = false,
  shape = "bars",
}: {
  label: string;
  points: ChartPoint[];
  format: (value: number | null) => string;
  /** Said in the chart's description ("limite 100"). */
  limitText?: string | null;
  /** How the readout names a bucket: "em 04/12", "na semana de 01/12", "em dez/26". */
  bucketWord?: "dia" | "semana" | "mes";
  /** Values below zero are a loss: said in words next to each one. */
  signed?: boolean;
  /** "line" for how something evolves; it falls back to bars when there are few periods. */
  shape?: "bars" | "line";
}) {
  const [active, setActive] = useState<number | null>(null);
  const known = points.flatMap((point) => (point.value === null ? [] : [point.value]));
  if (known.length === 0) return null;
  const when = (item: ChartPoint) =>
    bucketWord === "semana" ? `na semana de ${item.label}` : `em ${item.label}`;
  const units = { dia: "dias", semana: "semanas", mes: "meses" }[bucketWord];

  if (!plottable(known)) {
    const only = points.find((item) => item.value);
    return (
      <p className="text-[0.8125rem] text-ink-soft">
        {only ? (
          <>
            <span className="font-semibold text-ink">{format(only.value)}</span> {when(only)}
            {", o único período com movimento. "}
          </>
        ) : (
          `Nada nos últimos ${points.length} ${units}. `
        )}
        O gráfico aparece a partir de dois períodos.
      </p>
    );
  }

  const scale = scaleFor(known, known.every(Number.isInteger));
  // The description names values a bucket really has, not the zero the scale includes.
  const highest = Math.max(...known);
  const lowest = Math.min(...known);
  const zero = yOf(scale, 0);
  const step = PLOT_WIDTH / points.length;
  const bar = Math.max(1, step - GAP);
  const point = active === null ? null : points[active];
  const line = shape === "line" && points.length > 12;
  const summary = `${label}, ${points.length} ${units} de ${points[0]?.label} a ${points[points.length - 1]?.label}: maior valor ${format(highest)}${lowest < 0 ? `, menor valor ${format(lowest)}` : ""}${limitText ? `, ${limitText}` : ""}.`;

  return (
    <figure className="grid gap-1">
      <Readout>
        {point ? (
          <>
            <strong className="font-semibold text-ink">{format(point.value)}</strong>
            {signed && point.value !== null && point.value < 0 ? " (prejuízo)" : ""} {when(point)}
          </>
        ) : (
          `Toque ou passe o cursor ${line ? "na linha" : "nas barras"} para ver cada período.`
        )}
      </Readout>
      <Plot
        summary={summary}
        scale={scale}
        labels={points.map((item) => item.label)}
        format={format}
        onPick={setActive}
        overlay={
          line &&
          active !== null &&
          point?.value != null && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute size-2.5 -translate-1/2 rounded-full bg-leaf ring-2 ring-card"
              style={{
                left: `${((active + 0.5) / points.length) * 100}%`,
                top: yOf(scale, point.value),
              }}
            />
          )
        }
      >
        {line ? (
          <Line points={points} step={step} y={(value) => yOf(scale, value)} active={active} />
        ) : (
          points.map((item, index) => {
            if (item.value === null) return null;
            const height =
              item.value === 0 ? 3 : Math.max(2, Math.abs(yOf(scale, item.value) - zero));
            return (
              <rect
                key={item.key}
                x={index * step + GAP / 2}
                y={item.value === 0 ? zero - 2 : item.value > 0 ? zero - height : zero + 1}
                width={bar}
                height={height}
                rx={2}
                className={cn(
                  item.value === 0
                    ? "fill-ink-soft"
                    : item.value > 0
                      ? "fill-leaf"
                      : "fill-chart-loss",
                )}
                opacity={active === null || active === index ? 1 : 0.55}
              />
            );
          })
        )}
      </Plot>
      <Values>
        <table className="w-full max-w-sm text-left">
          <caption className="sr-only">{label}, por período</caption>
          <thead>
            <tr className="text-ink-soft">
              <th scope="col" className="py-1 font-medium">
                Período
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Valor
              </th>
            </tr>
          </thead>
          <tbody>
            {[...points].reverse().map((item) => (
              <tr key={item.key} className="border-t border-line">
                <th scope="row" className="py-1 font-normal">
                  {item.label}
                </th>
                <td className="py-1 text-right tabular-nums">
                  {format(item.value)}
                  {signed && item.value !== null && item.value < 0 ? " (prejuízo)" : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Values>
    </figure>
  );
}

/** The line and its area; a period without data breaks it instead of being drawn as zero. */
function Line({
  points,
  step,
  y,
  active,
}: {
  points: ChartPoint[];
  step: number;
  y: (value: number) => number;
  active: number | null;
}) {
  const runs: Array<Array<[number, number]>> = [[]];
  points.forEach((item, index) => {
    if (item.value === null) runs.push([]);
    else runs[runs.length - 1]?.push([(index + 0.5) * step, y(item.value)]);
  });
  return (
    <>
      {runs
        .filter((run) => run.length > 0)
        .map((run) => {
          const path = run.map(([x, top]) => `${x},${top}`).join(" L");
          const first = run[0]?.[0] ?? 0;
          const last = run[run.length - 1]?.[0] ?? 0;
          return (
            <g key={first}>
              <path d={`M${first},${y(0)} L${path} L${last},${y(0)} Z`} className="fill-leaf/12" />
              <path
                d={`M${path}${run.length === 1 ? ` h0.01` : ""}`}
                fill="none"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                className="stroke-leaf"
              />
            </g>
          );
        })}
      {active !== null && (
        <line
          x1={(active + 0.5) * step}
          x2={(active + 0.5) * step}
          y1={0}
          y2={PLOT_HEIGHT}
          vectorEffect="non-scaling-stroke"
          className="stroke-line-strong"
        />
      )}
    </>
  );
}
