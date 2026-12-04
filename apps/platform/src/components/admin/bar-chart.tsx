"use client";

import { useState } from "react";

// The panel's one chart pattern (E52, dataviz skill): bars on one baseline, one hue (the
// platform's leaf), 2 px gaps, rounded data ends. A bucket without data draws nothing (a gap,
// not a zero); a real zero is a short gray mark. Negative values (a loss) go below a zero line
// in the validated loss hue and are said in words in the readout and the table. Hovering or
// touching shows a bucket's value; "Ver valores" carries every value without a pointer.

export interface ChartPoint {
  key: string;
  /** Short label of the bucket ("04/12", "dez/26"). */
  label: string;
  value: number | null;
}

const WIDTH = 600;
const HEIGHT = 96;
const GAP = 2;

export function BarChart({
  label,
  points,
  format,
  limitText,
  bucketWord = "dia",
  signed = false,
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
}) {
  const [active, setActive] = useState<number | null>(null);
  const known = points.filter((point) => point.value !== null).map((point) => point.value ?? 0);
  if (known.length === 0) return null;
  const max = Math.max(...known, 0);
  const min = Math.min(...known, 0);
  // The description names values a bucket really has, not the zero the scale includes.
  const highest = Math.max(...known);
  const lowest = Math.min(...known);
  const span = max - min > 0 ? max - min : 1;
  // The zero line sits where the scale puts it: at the bottom when nothing is negative.
  const zero = HEIGHT - 2 - ((0 - min) / span) * (HEIGHT - 4);
  const step = WIDTH / points.length;
  const bar = Math.max(1, step - GAP);
  const first = points[0]?.label ?? "";
  const last = points[points.length - 1]?.label ?? "";
  const point = active === null ? null : points[active];
  const negative = min < 0;
  const units = { dia: "dias", semana: "semanas", mes: "meses" }[bucketWord];
  const summary = `${label}, ${points.length} ${units} de ${first} a ${last}: maior valor ${format(highest)}${negative ? `, menor valor ${format(lowest)}` : ""}${limitText ? `, ${limitText}` : ""}.`;
  const when = (item: ChartPoint) =>
    bucketWord === "semana" ? `na semana de ${item.label}` : `em ${item.label}`;

  function pick(clientX: number, rect: DOMRect) {
    const index = Math.floor(((clientX - rect.left) / rect.width) * points.length);
    setActive(Math.min(points.length - 1, Math.max(0, index)));
  }

  return (
    <figure className="grid gap-1">
      <p className="min-h-5 text-[0.8125rem] text-ink-soft" aria-live="polite">
        {point ? (
          <>
            <strong className="font-semibold text-ink">{format(point.value)}</strong>
            {signed && point.value !== null && point.value < 0 ? " (prejuízo)" : ""} {when(point)}
          </>
        ) : (
          "Toque ou passe o cursor nas barras para ver cada período."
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
        <line x1={0} x2={WIDTH} y1={zero + 0.5} y2={zero + 0.5} className="stroke-line" />
        {points.map((item, index) => {
          if (item.value === null) return null;
          const x = index * step + GAP / 2;
          const opacity = active === null || active === index ? 1 : 0.55;
          if (item.value === 0) {
            return (
              <rect
                key={item.key}
                x={x}
                y={zero - 2}
                width={bar}
                height={3}
                rx={1}
                className="fill-ink-soft"
                opacity={opacity}
              />
            );
          }
          const h = Math.max(2, (Math.abs(item.value) / span) * (HEIGHT - 4));
          return (
            <rect
              key={item.key}
              x={x}
              y={item.value > 0 ? zero - h : zero + 1}
              width={bar}
              height={h}
              rx={2}
              className={item.value > 0 ? "fill-leaf" : "fill-chart-loss"}
              opacity={opacity}
            />
          );
        })}
      </svg>
      <div className="flex justify-between text-[0.75rem] text-ink-soft" aria-hidden="true">
        <span>{first}</span>
        <span>{last}</span>
      </div>
      <details className="text-[0.8125rem]">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-leaf-deep">
          Ver valores
        </summary>
        <table className="mt-2 w-full max-w-sm text-left">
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
      </details>
    </figure>
  );
}
