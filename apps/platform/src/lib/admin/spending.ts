import { type ServiceId, services } from "@/config/services";
import { type CostSnapshot, serviceCostIncrements } from "./trends";

// The month's spending in the team panel (Custos), pure so it is tested without a database. Each
// service has one line: the real amount where the platform can read it (AI, domains, Stripe's
// fees), the monthly cost the team typed for the others, or no value at all. A missing value is
// never a zero and never a guess. Dollars, as most services bill; reais at the configured rate.

export type SpendingSource = "real" | "fixo" | "estimado";

export interface FixedCost {
  service: string;
  /** First day of the month it applies from, until a newer one. */
  fromMonth: string;
  /** Null: the team cleared it, so the service has no data again. */
  amount: number | null;
  currency: "usd" | "brl";
}

export interface SpendingInput {
  /** São Paulo day (YYYY-MM-DD). */
  today: string;
  /** Reais per dollar. */
  rate: number;
  /** Null when the cost log could not be read. `previousUsd` goes up to the same day. */
  ai: {
    monthUsd: number;
    previousUsd: number;
    last7Usd: number;
    /** The first day with a call: a month before it has no data. */
    firstDay: string | null;
  } | null;
  /** Cost snapshots of the services since the month before. */
  usage: Array<{ service: string; metric: string; day: string; costUsd: number }>;
  usageRead: boolean;
  fixed: FixedCost[];
  /** Real fees charged by Stripe; null when payments are not live or could not be read. */
  stripe: { feesBrl: number; previousFeesBrl: number } | null;
  /** Real revenue minus refunds; null until real payments exist. */
  revenue: { netBrl: number; previousNetBrl: number } | null;
}

export interface SpendingLine {
  id: ServiceId;
  name: string;
  usd: number | null;
  previousUsd: number | null;
  source: SpendingSource | null;
  /** The team can type a monthly cost: there is no API to read the real one. */
  typed: boolean;
}

export interface SpendingAnswer {
  lines: SpendingLine[];
  /** Null when the AI's spend, the largest part, could not be read. */
  totalUsd: number | null;
  /** The same services up to the same day of the month before; null when they differ. */
  previousUsd: number | null;
  projectionUsd: number | null;
  revenueBrl: number | null;
  previousRevenueBrl: number | null;
  resultBrl: number | null;
  previousResultBrl: number | null;
  /** Names of the services with no value. */
  unknown: string[];
  rate: number;
  today: string;
  previousSameDay: string;
}

/** The services with a real amount; the others are typed. */
const READ: ServiceId[] = ["ai", "domains", "stripe"];
export const TYPED_SERVICES = services
  .map((service) => service.id)
  .filter((id) => !READ.includes(id));

const money = (value: number) => Math.round(value * 1e4) / 1e4;
const iso = (date: Date) => date.toISOString().slice(0, 10);

export function monthEdges(today: string) {
  const [year = 0, month = 0, day = 0] = today.split("-").map(Number);
  const lastOf = (y: number, m: number) => new Date(Date.UTC(y, m, 0, 12)).getUTCDate();
  const previousLast = lastOf(year, month - 1);
  return {
    first: `${today.slice(0, 7)}-01`,
    today,
    previousFirst: iso(new Date(Date.UTC(year, month - 2, 1, 12))),
    previousSameDay: iso(new Date(Date.UTC(year, month - 2, Math.min(day, previousLast), 12))),
    daysLeft: lastOf(year, month) - day,
  };
}

export function spendingOf(input: SpendingInput): SpendingAnswer {
  const edges = monthEdges(input.today);
  const toUsd = (row: FixedCost) =>
    row.amount === null ? null : row.currency === "usd" ? row.amount : row.amount / input.rate;
  const typedIn = (id: string, month: string): number | null => {
    const row = input.fixed
      .filter((item) => item.service === id && item.fromMonth <= month)
      .sort((a, b) => b.fromMonth.localeCompare(a.fromMonth))[0];
    return row ? toUsd(row) : null;
  };
  const periodOf = (service: string, metric: string): CostSnapshot["period"] =>
    services.find((item) => item.id === service)?.metrics.find((item) => item.key === metric)
      ?.period ?? "month";
  const usedIn = (id: string, first: string, last: string): number =>
    serviceCostIncrements(
      input.usage
        .filter((row) => row.service === id)
        .map((row) => ({ ...row, period: periodOf(row.service, row.metric) })),
    )
      .filter((row) => row.day >= first && row.day <= last)
      .reduce((sum, row) => sum + row.value, 0);

  const lines = services.map((service): SpendingLine => {
    const base = { id: service.id, name: service.name, typed: !READ.includes(service.id) };
    const none = { ...base, usd: null, previousUsd: null, source: null };
    if (service.id === "ai") {
      if (!input.ai) return none;
      const known = input.ai.firstDay !== null && input.ai.firstDay <= edges.previousSameDay;
      return {
        ...base,
        usd: money(input.ai.monthUsd),
        previousUsd: known ? money(input.ai.previousUsd) : null,
        source: "real",
      };
    }
    if (service.id === "stripe") {
      if (!input.stripe) return none;
      return {
        ...base,
        usd: money(input.stripe.feesBrl / input.rate),
        previousUsd: money(input.stripe.previousFeesBrl / input.rate),
        source: "real",
      };
    }
    const used = usedIn(service.id, edges.first, edges.today);
    const usedBefore = usedIn(service.id, edges.previousFirst, edges.previousSameDay);
    if (service.id === "domains") {
      if (!input.usageRead) return none;
      return { ...base, usd: money(used), previousUsd: money(usedBefore), source: "real" };
    }
    // Past a free plan the usage has a list price: an estimate, on top of what was typed.
    const typed = typedIn(service.id, edges.first);
    const typedBefore = typedIn(service.id, edges.previousFirst);
    return {
      ...base,
      usd: typed === null && used === 0 ? null : money((typed ?? 0) + used),
      previousUsd:
        typedBefore === null && usedBefore === 0 ? null : money((typedBefore ?? 0) + usedBefore),
      source: used > 0 ? "estimado" : typed === null ? null : "fixo",
    };
  });

  const known = lines.filter((line) => line.usd !== null);
  const sum = (key: "usd" | "previousUsd") =>
    money(known.reduce((total, line) => total + (line[key] ?? 0), 0));
  const totalUsd = input.ai ? sum("usd") : null;
  const comparable = known.every((line) => line.previousUsd !== null);
  const previousUsd = totalUsd !== null && comparable ? sum("previousUsd") : null;
  const brl = (usd: number) => Math.round(usd * input.rate * 100) / 100;
  const result = (net: number | undefined, usd: number | null) =>
    net === undefined || usd === null ? null : Math.round((net - brl(usd)) * 100) / 100;

  return {
    lines,
    totalUsd,
    previousUsd,
    projectionUsd:
      totalUsd !== null && input.ai
        ? money(totalUsd + (input.ai.last7Usd / 7) * edges.daysLeft)
        : null,
    revenueBrl: input.revenue?.netBrl ?? null,
    previousRevenueBrl: input.revenue?.previousNetBrl ?? null,
    resultBrl: result(input.revenue?.netBrl, totalUsd),
    previousResultBrl: result(input.revenue?.previousNetBrl, previousUsd),
    unknown: lines.filter((line) => line.usd === null).map((line) => line.name),
    rate: input.rate,
    today: input.today,
    previousSameDay: edges.previousSameDay,
  };
}

// The stacked chart cannot carry twelve colours: the tasks go in four groups, and the bars by
// task below it name each one.
export const TASK_GROUPS = [
  { id: "desenho", label: "Desenho" },
  { id: "texto", label: "Texto e ajustes" },
  { id: "critica", label: "Crítica" },
  { id: "conferencia", label: "Conferência" },
] as const;
export type TaskGroup = (typeof TASK_GROUPS)[number]["id"];

export function taskGroup(task: string): TaskGroup {
  if (["copy", "repair", "rewrite"].includes(task)) return "texto";
  if (["critic_first", "critic_final", "review"].includes(task)) return "critica";
  if (["classify", "compliance"].includes(task)) return "conferencia";
  return "desenho";
}
