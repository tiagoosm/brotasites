"use client";

import type { Scale } from "@/lib/admin/chart-scale";

// The frame every chart over time shares: the value axis with round numbers, faint grid lines,
// the first, middle and last period under it, and the pointer (or finger) turned into a period.
// The drawing inside uses the frame's units: PLOT_WIDTH across, PLOT_HEIGHT pixels down.

export const PLOT_WIDTH = 600;
export const PLOT_HEIGHT = 132;

/** Where a value sits, in pixels from the top. */
export function yOf(scale: Scale, value: number): number {
  return ((scale.max - value) / (scale.max - scale.min)) * PLOT_HEIGHT;
}

export function Plot({
  summary,
  scale,
  labels,
  format,
  onPick,
  overlay,
  children,
}: {
  summary: string;
  scale: Scale;
  labels: string[];
  format: (value: number) => string;
  onPick: (index: number | null) => void;
  /** HTML drawn over the plot (a point keeps its shape, which the stretched drawing would not). */
  overlay?: React.ReactNode;
  children: React.ReactNode;
}) {
  const middle = labels.length > 6 ? labels[Math.floor((labels.length - 1) / 2)] : null;
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 pt-2">
      <div
        aria-hidden="true"
        className="grid text-right text-[0.75rem] text-ink-soft tabular-nums"
        style={{ height: PLOT_HEIGHT }}
      >
        {scale.ticks.map((tick) => (
          <span
            key={tick}
            className="col-start-1 row-start-1 h-0 leading-none whitespace-nowrap"
            style={{ transform: `translateY(calc(${yOf(scale, tick)}px - 0.5em))` }}
          >
            {format(tick)}
          </span>
        ))}
      </div>
      <div className="relative" style={{ height: PLOT_HEIGHT }}>
        <svg
          viewBox={`0 0 ${PLOT_WIDTH} ${PLOT_HEIGHT}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={summary}
          className="h-full w-full touch-pan-y overflow-visible"
          onPointerMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            const index = Math.floor(((event.clientX - box.left) / box.width) * labels.length);
            onPick(Math.min(labels.length - 1, Math.max(0, index)));
          }}
          onPointerDown={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            const index = Math.floor(((event.clientX - box.left) / box.width) * labels.length);
            onPick(Math.min(labels.length - 1, Math.max(0, index)));
          }}
          onPointerLeave={(event) => {
            // A finger lifts after each touch: what it chose stays on the screen.
            if (event.pointerType === "mouse") onPick(null);
          }}
        >
          <rect width={PLOT_WIDTH} height={PLOT_HEIGHT} fill="transparent" />
          {scale.ticks.map((tick) => (
            <line
              key={tick}
              x1={0}
              x2={PLOT_WIDTH}
              y1={yOf(scale, tick)}
              y2={yOf(scale, tick)}
              vectorEffect="non-scaling-stroke"
              className={tick === 0 ? "stroke-line-strong" : "stroke-line"}
            />
          ))}
          {children}
        </svg>
        {overlay}
      </div>
      <div
        aria-hidden="true"
        className="col-start-2 mt-1 flex justify-between text-[0.75rem] text-ink-soft"
      >
        <span>{labels[0]}</span>
        {middle && <span>{middle}</span>}
        <span>{labels[labels.length - 1]}</span>
      </div>
    </div>
  );
}

/** One line that never changes the chart's height: a hint, or the chosen period's values. */
export function Readout({ children }: { children: React.ReactNode }) {
  return (
    <p className="min-h-5 text-[0.8125rem] text-ink-soft" aria-live="polite">
      {children}
    </p>
  );
}

export function Values({ children }: { children: React.ReactNode }) {
  return (
    <details className="text-[0.8125rem]">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-leaf-deep">
        Ver valores
      </summary>
      {/* Focusable, so the keyboard can scroll it. */}
      <section
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling area needs the focus
        tabIndex={0}
        aria-label="Valores do gráfico"
        className="mt-2 max-h-80 overflow-auto"
      >
        {children}
      </section>
    </details>
  );
}
