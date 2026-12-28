// The value axis of the panel's charts: round numbers that cover the data, always with zero.

export interface Scale {
  min: number;
  max: number;
  ticks: number[];
}

const STEPS = [1, 2, 2.5, 5, 10];
const tidy = (value: number) => Number(value.toPrecision(12));

/** Up to four or five marks; `whole` for counts, which have no half. */
export function scaleFor(values: number[], whole = false): Scale {
  const top = Math.max(0, ...values);
  const bottom = Math.min(0, ...values);
  const span = top - bottom || 1;
  const rough = span / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  let step = tidy(power * (STEPS.find((item) => item * power >= rough - 1e-12) ?? 10));
  if (whole) step = Math.max(1, Math.ceil(step));
  const min = tidy(Math.floor(tidy(bottom / step)) * step);
  const highest = tidy(Math.ceil(tidy(top / step)) * step);
  // All zeros still get a scale; all losses end at zero.
  const max = highest === 0 && min === 0 ? step : highest;
  const ticks: number[] = [];
  for (let value = min; value <= max + step / 2; value += step) ticks.push(tidy(value));
  return { min, max, ticks };
}

/** Whether there is enough to draw: with a single period, the number alone says more. */
export function plottable(values: Array<number | null>): boolean {
  return values.filter((value) => value !== null && value !== 0).length >= 2;
}

/** The funnel step that loses the largest share of the one before; null when none loses. */
export function biggestLoss(steps: number[]): number | null {
  let found: number | null = null;
  let lowest = 1;
  steps.forEach((value, index) => {
    const before = steps[index - 1] ?? 0;
    if (index === 0 || before <= 0) return;
    if (value / before < lowest) {
      lowest = value / before;
      found = index;
    }
  });
  return found;
}

/** A card's comparison with the month before, up to the same day ("20/11"). */
export function deltaText(
  current: number | null,
  previous: number | null,
  format: (value: number) => string,
  until: string,
): string | null {
  if (current === null) return null;
  if (previous === null) return "Sem comparação: falta o mês anterior";
  if (previous <= 0) return `Até ${until} era ${format(previous)}`;
  const share = Math.round(((current - previous) / previous) * 100);
  const base = `até ${until} (${format(previous)})`;
  if (share === 0) return `Igual a ${base}`;
  return `${Math.abs(share)}% ${share > 0 ? "a mais" : "a menos"} que ${base}`;
}
