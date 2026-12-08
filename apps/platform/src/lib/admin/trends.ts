// E52 PR 5: the trends of the team panel (Receita e lucro, Qualidade, Funil), pure so they are
// tested without a database. Rows are grouped in São Paulo days, then in the period the team
// picked: the last 30 days, 12 weeks (Monday first) or 12 months. An empty bucket is a real
// zero; a source that could not be read is never turned into zeros (the reader says so).

export type TrendPeriod = "dia" | "semana" | "mes";

export interface Bucket {
  key: string;
  label: string;
  /** First and last São Paulo day of the bucket (YYYY-MM-DD, inclusive). */
  first: string;
  last: string;
}

export interface DayValue {
  day: string;
  value: number;
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function parsePeriod(raw: string | null | undefined): TrendPeriod {
  return raw === "semana" || raw === "mes" ? raw : "dia";
}

/** The São Paulo day of an instant. */
export function spDay(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(iso));
}

function shift(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const dm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

export function buckets(period: TrendPeriod, today: string): Bucket[] {
  if (period === "dia") {
    return Array.from({ length: 30 }, (_, index) => {
      const day = shift(today, index - 29);
      return { key: day, label: dm(day), first: day, last: day };
    });
  }
  if (period === "semana") {
    const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
    const monday = shift(today, -((weekday + 6) % 7));
    return Array.from({ length: 12 }, (_, index) => {
      const first = shift(monday, (index - 11) * 7);
      return { key: first, label: dm(first), first, last: shift(first, 6) };
    });
  }
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1;
  return Array.from({ length: 12 }, (_, index) => {
    const start = new Date(Date.UTC(year, month + index - 11, 1, 12));
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0, 12));
    const first = start.toISOString().slice(0, 10);
    return {
      key: first.slice(0, 7),
      label: `${MONTHS[start.getUTCMonth()]}/${String(start.getUTCFullYear()).slice(2)}`,
      first,
      last: end.toISOString().slice(0, 10),
    };
  });
}

function indexOf(list: Bucket[], day: string): number {
  return list.findIndex((bucket) => day >= bucket.first && day <= bucket.last);
}

export function countBy(list: Bucket[], days: string[]): number[] {
  const counts = list.map(() => 0);
  for (const day of days) {
    const index = indexOf(list, day);
    if (index >= 0) counts[index] = (counts[index] ?? 0) + 1;
  }
  return counts;
}

export function sumBy(list: Bucket[], rows: DayValue[]): number[] {
  const sums = list.map(() => 0);
  for (const row of rows) {
    const index = indexOf(list, row.day);
    if (index >= 0) sums[index] = (sums[index] ?? 0) + row.value;
  }
  return sums;
}

/** The average of the values in each bucket, or null where there is none. */
export function averageBy(list: Bucket[], rows: DayValue[]): Array<number | null> {
  const sums = sumBy(list, rows);
  const counts = countBy(
    list,
    rows.map((row) => row.day),
  );
  return sums.map((sum, index) => {
    const count = counts[index] ?? 0;
    return count > 0 ? Math.round((sum / count) * 10) / 10 : null;
  });
}

export interface CostSnapshot {
  service: string;
  metric: string;
  period: "day" | "month" | "now";
  day: string;
  costUsd: number;
}

/**
 * The cost each snapshot adds. A "day" metric's cost is that day's; a month-to-date ("month")
 * or current ("now") one grows during the month, so only what passes the month's highest value
 * so far counts (never negative), and a month's total is counted once.
 */
export function serviceCostIncrements(rows: CostSnapshot[]): DayValue[] {
  const sorted = [...rows].sort((a, b) => a.day.localeCompare(b.day));
  const last = new Map<string, { month: string; cost: number }>();
  const answer: DayValue[] = [];
  for (const row of sorted) {
    if (row.period === "day") {
      answer.push({ day: row.day, value: row.costUsd });
      continue;
    }
    const key = `${row.service}/${row.metric}`;
    const month = row.day.slice(0, 7);
    const before = last.get(key);
    // The month's highest value so far: a dip and a rise back within the month is not new cost.
    const base = before && before.month === month ? before.cost : 0;
    answer.push({ day: row.day, value: Math.max(0, round(row.costUsd - base)) });
    last.set(key, { month, cost: Math.max(base, row.costUsd) });
  }
  return answer;
}

const round = (value: number) => Math.round(value * 1e6) / 1e6;

export interface RevenueBucket {
  /** In cents (R$). */
  gross: number;
  refunds: number;
  net: number;
}

/**
 * Real revenue only: the caller passes real Stripe payments that were paid (a refunded one was paid
 * too) and the refunds of those payments. Test (stub) payments never reach here. Null until
 * real payments are on.
 */
export function revenueBy(
  list: Bucket[],
  rows: {
    enabled: boolean;
    payments: Array<{ day: string; cents: number }>;
    refunds: Array<{ day: string; cents: number }>;
  },
): RevenueBucket[] | null {
  if (!rows.enabled) return null;
  const gross = sumBy(
    list,
    rows.payments.map((row) => ({ day: row.day, value: row.cents })),
  );
  const refunds = sumBy(
    list,
    rows.refunds.map((row) => ({ day: row.day, value: row.cents })),
  );
  return list.map((_, index) => ({
    gross: gross[index] ?? 0,
    refunds: refunds[index] ?? 0,
    net: (gross[index] ?? 0) - (refunds[index] ?? 0),
  }));
}

export interface Profit {
  costBrl: number;
  profitBrl: number | null;
  marginPerSiteBrl: number | null;
  /** "estimado" when a dollar cost was converted at the configured rate. */
  quality: "real" | "estimado";
  loss: boolean;
}

const cents = (value: number) => Math.round(value * 100) / 100;

export function profitOf(input: {
  netCents: number | null;
  costUsd: number;
  published: number;
  rate: number;
}): Profit {
  const costBrl = cents(input.costUsd * input.rate);
  const quality = input.costUsd > 0 ? "estimado" : "real";
  if (input.netCents === null) {
    return { costBrl, profitBrl: null, marginPerSiteBrl: null, quality, loss: false };
  }
  const profitBrl = cents(input.netCents / 100 - costBrl);
  return {
    costBrl,
    profitBrl,
    marginPerSiteBrl: input.published > 0 ? cents(profitBrl / input.published) : null,
    quality,
    loss: profitBrl < 0,
  };
}

/**
 * Review time: for each approval by the team, the hours since that site's last finished build
 * before it, dated by the approval's São Paulo day. An approval with no build before it is left
 * out (never a guessed time).
 */
export function reviewHours(
  built: Array<{ siteId: string; at: string }>,
  approvals: Array<{ siteId: string; at: string }>,
): DayValue[] {
  const answer: DayValue[] = [];
  for (const approval of approvals) {
    const before = built
      .filter((build) => build.siteId === approval.siteId && build.at <= approval.at)
      .sort((a, b) => b.at.localeCompare(a.at))[0];
    if (!before) continue;
    const hours = (Date.parse(approval.at) - Date.parse(before.at)) / 3_600_000;
    answer.push({ day: spDay(approval.at), value: Math.round(hours * 10) / 10 });
  }
  return answer;
}

export interface TrendSeries {
  values: Array<number | null>;
  quality: "real" | "estimado";
  /** Its source could not be read: the page says so instead of "nothing in the period". */
  unreadable?: boolean;
}

export interface TrendsAnswer {
  period: TrendPeriod;
  buckets: Bucket[];
  /** Null until real payments exist (revenue then reads "Sem dados ainda"). */
  /** E54: `renewals` is the part of `gross` that came from yearly renewals. */
  revenue: {
    gross: TrendSeries;
    refunds: TrendSeries;
    net: TrendSeries;
    renewals: TrendSeries;
  } | null;
  costUsd: TrendSeries;
  costBrl: TrendSeries;
  aiUsd: TrendSeries;
  profit: TrendSeries | null;
  marginPerSite: TrendSeries | null;
  created: TrendSeries;
  built: TrendSeries;
  published: TrendSeries;
  failures: TrendSeries;
  approvals: TrendSeries;
  changes: TrendSeries;
  reviewHours: TrendSeries;
  rate: { brlPerUsd: number; toVerify: boolean };
  unreadable: string[];
}
