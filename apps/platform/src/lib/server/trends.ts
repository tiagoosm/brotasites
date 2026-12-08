import type { SupabaseClient } from "@supabase/supabase-js";
import { limits } from "@/config/limits";
import { type ServiceId, serviceConfig } from "@/config/services";
import {
  averageBy,
  type Bucket,
  buckets,
  countBy,
  profitOf,
  revenueBy,
  reviewHours,
  serviceCostIncrements,
  spDay,
  sumBy,
  type TrendPeriod,
  type TrendSeries,
  type TrendsAnswer,
} from "@/lib/admin/trends";
import { stripeLive } from "@/lib/payments/stripe-env";

export type { TrendSeries, TrendsAnswer };

// E52 PR 5: the rows behind "Receita e lucro", "Qualidade" and the funnel's trends. Each source
// is read on its own: one that fails is named in `unreadable` and its series is all null, never
// zeros. A source that hits the reading limit marks its series "estimado". Revenue counts only
// real payments: Stripe's live mode (livemode = true); test and stub payments are never read here.

/** Rows read per source at most; past it the series is marked as an estimate. */
export const TREND_ROW_LIMIT = 10_000;

interface Read<T> {
  rows: T[];
  truncated: boolean;
}

export interface TrendSources {
  /** Real Stripe payments paid in the window (a refunded one was paid too). */
  payments(since: string): Promise<Read<{ at: string; cents: number; purpose?: string }>>;
  /** Refunds of real Stripe payments, by the day they were made. */
  refunds(since: string): Promise<Read<{ at: string; cents: number }>>;
  aiSpend(firstDay: string): Promise<Read<{ day: string; usd: number }>>;
  serviceCosts(
    firstDay: string,
  ): Promise<Read<{ service: string; metric: string; day: string; costUsd: number }>>;
  /** When each site was created (including removed ones). */
  sitesCreated(since: string): Promise<Read<string>>;
  events(since: string): Promise<Read<{ siteId: string; kind: string; at: string }>>;
  failedJobs(since: string): Promise<Read<string>>;
  decisions(since: string): Promise<Read<{ siteId: string; action: string; at: string }>>;
}

/** A source that could not be read: no values, and flagged so the page never says "none". */
const unknown = (list: Bucket[]): TrendSeries => ({
  values: list.map(() => null),
  quality: "real",
  unreadable: true,
});

function series(values: Array<number | null>, truncated: boolean, estimate = false): TrendSeries {
  return { values, quality: truncated || estimate ? "estimado" : "real" };
}

const money = (value: number) => Math.round(value * 100) / 100;

function periodOf(service: string, metric: string): "day" | "month" | "now" {
  try {
    return (
      serviceConfig(service as ServiceId).metrics.find((item) => item.key === metric)?.period ??
      "month"
    );
  } catch {
    return "month";
  }
}

export async function loadTrends(
  sources: TrendSources,
  options: {
    period: TrendPeriod;
    today: string;
    env: Record<string, string | undefined>;
    rate: number;
    rateToVerify?: boolean;
  },
): Promise<TrendsAnswer> {
  const list = buckets(options.period, options.today);
  const firstDay = list[0]?.first ?? options.today;
  // A São Paulo day starts at 03:00 UTC; reading from the UTC midnight before is enough.
  const since = `${firstDay}T00:00:00Z`;
  const unreadable: string[] = [];

  async function read<T>(label: string, run: () => Promise<Read<T>>): Promise<Read<T> | null> {
    try {
      return await run();
    } catch {
      unreadable.push(label);
      return null;
    }
  }

  // Month-to-date costs need the month's earlier snapshots to count only their increase.
  const [payments, refunds, ai, services, created, events, failed, decisions] = await Promise.all([
    read("pagamentos", () => sources.payments(since)),
    read("reembolsos", () => sources.refunds(since)),
    read("custo de IA", () => sources.aiSpend(firstDay)),
    read("custo dos serviços", () => sources.serviceCosts(`${firstDay.slice(0, 7)}-01`)),
    read("sites criados", () => sources.sitesCreated(since)),
    read("etapas dos sites", () => sources.events(since)),
    read("falhas de geração", () => sources.failedJobs(since)),
    read("decisões da equipe", () => sources.decisions(since)),
  ]);

  const aiValues = ai
    ? sumBy(
        list,
        ai.rows.map((row) => ({ day: row.day, value: row.usd })),
      )
    : null;
  const serviceValues = services
    ? sumBy(
        list,
        serviceCostIncrements(
          services.rows
            .filter((row) => row.service !== "ai")
            .map((row) => ({ ...row, period: periodOf(row.service, row.metric) })),
        ),
      )
    : null;
  const costValues =
    aiValues && serviceValues
      ? list.map((_, index) => money((aiValues[index] ?? 0) + (serviceValues[index] ?? 0)))
      : list.map(() => null);
  const costUnread = !(aiValues && serviceValues);
  // Service costs are overages priced from list prices (or a domain without a known price):
  // estimates. Only the AI's own spend is a real amount.
  const costTruncated = Boolean(
    ai?.truncated || services?.truncated || serviceValues?.some((value) => value > 0),
  );

  const enabled =
    payments !== null && refunds !== null && (stripeLive(options.env) || payments.rows.length > 0);
  const revenueRows =
    enabled && payments && refunds
      ? revenueBy(list, {
          enabled: true,
          payments: payments.rows.map((row) => ({ day: spDay(row.at), cents: row.cents })),
          refunds: refunds.rows.map((row) => ({ day: spDay(row.at), cents: row.cents })),
        })
      : null;
  const revenueTruncated = Boolean(payments?.truncated || refunds?.truncated);

  const kinds = (kind: string) =>
    (events?.rows ?? []).filter((row) => row.kind === kind).map((row) => spDay(row.at));
  const publishedValues = events ? countBy(list, kinds("published")) : null;

  const profits =
    revenueRows && costValues.every((value) => value !== null)
      ? revenueRows.map((bucket, index) =>
          profitOf({
            netCents: bucket.net,
            costUsd: costValues[index] ?? 0,
            published: publishedValues?.[index] ?? 0,
            rate: options.rate,
          }),
        )
      : null;

  const decisionRows = decisions?.rows ?? [];
  const approvalsAt = decisionRows.filter((row) => row.action === "approve");
  const built = (events?.rows ?? [])
    .filter((row) => row.kind === "site_built")
    .map((row) => ({ siteId: row.siteId, at: row.at }));

  return {
    period: options.period,
    buckets: list,
    revenue: revenueRows
      ? {
          gross: series(
            revenueRows.map((row) => row.gross / 100),
            revenueTruncated,
          ),
          refunds: series(
            revenueRows.map((row) => row.refunds / 100),
            revenueTruncated,
          ),
          net: series(
            revenueRows.map((row) => row.net / 100),
            revenueTruncated,
          ),
          // E54: the yearly renewals, part of the gross above.
          renewals: series(
            sumBy(
              list,
              (payments?.rows ?? [])
                .filter((row) => row.purpose === "renewal")
                .map((row) => ({ day: spDay(row.at), value: row.cents })),
            ).map((cents) => (cents ?? 0) / 100),
            revenueTruncated,
          ),
        }
      : null,
    costUsd: costUnread ? unknown(list) : series(costValues, costTruncated),
    costBrl: costUnread
      ? unknown(list)
      : series(
          costValues.map((value) => (value === null ? null : money(value * options.rate))),
          costTruncated,
          true,
        ),
    aiUsd: aiValues ? series(aiValues.map(money), Boolean(ai?.truncated)) : unknown(list),
    profit: profits
      ? series(
          profits.map((row) => row.profitBrl),
          revenueTruncated || costTruncated,
          profits.some((row) => row.quality === "estimado"),
        )
      : null,
    marginPerSite:
      profits && publishedValues
        ? series(
            profits.map((row) => row.marginPerSiteBrl),
            revenueTruncated || costTruncated || Boolean(events?.truncated),
            profits.some((row) => row.quality === "estimado"),
          )
        : null,
    created: created
      ? series(countBy(list, created.rows.map(spDay)), created.truncated)
      : unknown(list),
    built: events ? series(countBy(list, kinds("site_built")), events.truncated) : unknown(list),
    published: publishedValues
      ? series(publishedValues, Boolean(events?.truncated))
      : unknown(list),
    failures: failed
      ? series(countBy(list, failed.rows.map(spDay)), failed.truncated)
      : unknown(list),
    approvals: decisions
      ? series(
          countBy(
            list,
            approvalsAt.map((row) => spDay(row.at)),
          ),
          decisions.truncated,
        )
      : unknown(list),
    changes: decisions
      ? series(
          countBy(
            list,
            decisionRows
              .filter((row) => row.action === "request_changes")
              .map((row) => spDay(row.at)),
          ),
          decisions.truncated,
        )
      : unknown(list),
    reviewHours:
      decisions && events
        ? series(
            averageBy(list, reviewHours(built, approvalsAt)),
            decisions.truncated || events.truncated,
          )
        : unknown(list),
    rate: { brlPerUsd: options.rate, toVerify: options.rateToVerify ?? false },
    unreadable,
  };
}

type Page = (
  from: number,
  to: number,
) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;

/** Rows asked for per request; the hosted API answers at most its "Max rows" (1,000 by default). */
export const TREND_PAGE = 1000;

/**
 * Reads a query page by page (the server caps each answer), up to `limit` rows; reaching the
 * limit marks the reading as truncated, so its series is shown as an estimate.
 */
export async function readPages<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>,
  source: string,
  size = TREND_PAGE,
  limit = TREND_ROW_LIMIT,
): Promise<Read<T>> {
  const rows: T[] = [];
  while (rows.length < limit) {
    const want = Math.min(size, limit - rows.length);
    const { data, error } = await page(rows.length, rows.length + want - 1);
    if (error) throw new Error(source);
    const got = data ?? [];
    rows.push(...got);
    if (got.length < want) return { rows, truncated: false };
  }
  return { rows: rows.slice(0, limit), truncated: true };
}

async function mapped<R, T>(page: Page, source: string, map: (row: R) => T): Promise<Read<T>> {
  const read = await readPages(page as unknown as Parameters<typeof readPages<R>>[0], source);
  return { rows: read.rows.map(map), truncated: read.truncated };
}

type Row = Record<string, unknown>;

/** The sources over the platform's tables (service role), each in a stable order for paging. */
export function supabaseTrendSources(db: SupabaseClient): TrendSources {
  return {
    payments: (since) =>
      mapped(
        (from, to) =>
          db
            .from("payments")
            .select("id, amount_cents, paid_at, purpose")
            .eq("provider", "stripe")
            .eq("livemode", true)
            .in("status", ["paid", "refunded"])
            .gte("paid_at", since)
            .order("id")
            .range(from, to),
        "payments",
        (row: Row) => ({
          at: String(row.paid_at),
          cents: Number(row.amount_cents),
          purpose: String(row.purpose),
        }),
      ),
    refunds: (since) =>
      mapped(
        (from, to) =>
          db
            .from("refund_requests")
            .select("id, amount_cents, resolved_at, payments!inner(provider, livemode)")
            .eq("status", "refunded")
            .eq("payments.provider", "stripe")
            .eq("payments.livemode", true)
            .gte("resolved_at", since)
            .order("id")
            .range(from, to),
        "refunds",
        (row: Row) => ({ at: String(row.resolved_at), cents: Number(row.amount_cents) }),
      ),
    aiSpend: (firstDay) =>
      mapped(
        (from, to) =>
          db.from("ai_spend").select("day, usd").gte("day", firstDay).order("day").range(from, to),
        "ai_spend",
        (row: Row) => ({ day: String(row.day), usd: Number(row.usd) }),
      ),
    serviceCosts: (firstDay) =>
      mapped(
        (from, to) =>
          db
            .from("service_usage_snapshots")
            .select("service, metric, day, cost_usd, quality")
            .gte("day", firstDay)
            .neq("service", "ai")
            .not("cost_usd", "is", null)
            .order("day")
            .order("service")
            .order("metric")
            .range(from, to),
        "service_usage_snapshots",
        (row: Row) => ({
          service: String(row.service),
          metric: String(row.metric),
          day: String(row.day),
          costUsd: Number(row.cost_usd),
        }),
      ),
    async sitesCreated(since) {
      const [live, gone] = await Promise.all([
        mapped(
          (from, to) =>
            db
              .from("sites")
              .select("id, created_at")
              .gte("created_at", since)
              .order("id")
              .range(from, to),
          "sites",
          (row: Row) => String(row.created_at),
        ),
        mapped(
          (from, to) =>
            db
              .from("site_removals")
              .select("id, site_created_at")
              .gte("site_created_at", since)
              .order("id")
              .range(from, to),
          "site_removals",
          (row: Row) => String(row.site_created_at),
        ),
      ]);
      return { rows: [...live.rows, ...gone.rows], truncated: live.truncated || gone.truncated };
    },
    events(since) {
      // A build a little before the window still dates the review time of an approval inside it.
      const start = new Date(Date.parse(since) - 30 * 86_400_000).toISOString();
      return mapped(
        (from, to) =>
          db
            .from("site_events")
            .select("id, site_id, kind, created_at")
            .in("kind", ["site_built", "published"])
            .gte("created_at", start)
            .order("id")
            .range(from, to),
        "site_events",
        (row: Row) => ({
          siteId: String(row.site_id),
          kind: String(row.kind),
          at: String(row.created_at),
        }),
      );
    },
    failedJobs: (since) =>
      mapped(
        (from, to) =>
          db
            .from("jobs")
            .select("id, created_at, finished_at")
            .eq("status", "failed")
            .gte("created_at", since)
            .order("id")
            .range(from, to),
        "jobs",
        // Dated by when it failed; a failed job without an end time by when it started.
        (row: Row) => String(row.finished_at ?? row.created_at),
      ),
    decisions: (since) =>
      mapped(
        (from, to) =>
          db
            .from("admin_decisions")
            .select("id, site_id, action, created_at")
            .in("action", ["approve", "request_changes"])
            .gte("created_at", since)
            .order("id")
            .range(from, to),
        "admin_decisions",
        (row: Row) => ({
          siteId: String(row.site_id),
          action: String(row.action),
          at: String(row.created_at),
        }),
      ),
  };
}

/** The route's call: the configured rate (an estimate) and today in São Paulo. */
export function trendsFromDb(db: SupabaseClient, period: TrendPeriod, today: string) {
  return loadTrends(supabaseTrendSources(db), {
    period,
    today,
    env: process.env,
    rate: limits.usdToBrl.rate,
    rateToVerify: limits.usdToBrl.toVerify,
  });
}
