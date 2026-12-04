import { stripeLive } from "@/lib/payments/stripe-env";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ServiceId } from "@/config/services";
import { saoPauloDay, type UsageGap, type UsageSnapshot } from "@/lib/admin/services";
import { aiCollector } from "./ai";
import { cloudflareCollector } from "./cloudflare";
import {
  domainsCollector,
  jobsCollector,
  paymentsCollector,
  resendCollector,
  vercelCollector,
} from "./platform";
import { supabaseCollector } from "./supabase";
import type { Log, Missing, ServiceCollector, UsageReaders } from "./types";

// Runs every collector and saves what they read, one row per (service, metric, day): running it
// again the same day replaces the values. A collector that fails does not stop the others.

export interface CollectionAnswer {
  saved: number;
  missing: Array<Missing & { service: ServiceId }>;
  failed: ServiceId[];
}

export async function runServiceCollection(
  readers: Pick<UsageReaders, "save">,
  collectors: ServiceCollector[],
  day: string,
  log: Log = (line) => console.warn(line),
): Promise<CollectionAnswer> {
  const results = await Promise.allSettled(collectors.map((collector) => collector.collect(day)));
  const rows: UsageSnapshot[] = [];
  const gaps: UsageGap[] = [];
  const missing: CollectionAnswer["missing"] = [];
  const failed: ServiceId[] = [];
  results.forEach((result, index) => {
    const id = collectors[index]?.id;
    if (!id) return;
    if (result.status === "rejected") {
      failed.push(id);
      log(`services/${id}: collect_failed`);
      return;
    }
    rows.push(...result.value.snapshots);
    for (const item of result.value.missing) {
      missing.push({ service: id, ...item });
      // "to_verify" is a fact of the config, not of this run: the page reads it from there.
      if (item.reason !== "to_verify") {
        gaps.push({ service: id, metric: item.metric, day, reason: item.reason });
      }
    }
  });
  if (rows.length > 0 || gaps.length > 0) await readers.save(rows, gaps);
  return { saved: rows.length, missing, failed };
}

/**
 * From the start of São Paulo day `first` to the end of São Paulo day `last`, as UTC instants.
 * São Paulo has no daylight saving time since 2019: always UTC-3.
 */
export function saoPauloRange(first: string, last: string): [string, string] {
  const end = new Date(`${last}T00:00:00-03:00`);
  end.setUTCDate(end.getUTCDate() + 1);
  return [new Date(`${first}T00:00:00-03:00`).toISOString(), end.toISOString()];
}

/** The readers over the platform's database (service role). */
export function supabaseReaders(db: SupabaseClient): UsageReaders {
  return {
    async aiSpend(from, to) {
      const { data, error } = await db
        .from("ai_spend")
        .select("day, usd")
        .gte("day", from)
        .lte("day", to);
      if (error) throw new Error("ai_spend");
      return (data ?? []).map((row) => ({ day: String(row.day), usd: Number(row.usd) }));
    },
    async supabaseUsage() {
      const { data, error } = await db.rpc("server_supabase_usage");
      if (error || !data) throw new Error("server_supabase_usage");
      const usage = data as { dbBytes: number; storageBytes: number; mau: number };
      return {
        dbBytes: Number(usage.dbBytes),
        storageBytes: Number(usage.storageBytes),
        mau: Number(usage.mau),
      };
    },
    async customHostnames() {
      const { count, error } = await db
        .from("site_domains")
        .select("id", { count: "exact", head: true })
        .neq("status", "removed");
      if (error) throw new Error("site_domains");
      return count ?? 0;
    },
    async jobsOnDay(day) {
      const [from, to] = saoPauloRange(day, day);
      const count = async (failedOnly: boolean) => {
        let query = db
          .from("jobs")
          .select("id", { count: "exact", head: true })
          .gte("created_at", from)
          .lt("created_at", to);
        if (failedOnly) query = query.eq("status", "failed");
        const { count: found, error } = await query;
        if (error) throw new Error("jobs");
        return found ?? 0;
      };
      const [runs, failures] = await Promise.all([count(false), count(true)]);
      return { runs, failures };
    },
    async alertEmailsOnDay(day) {
      // One digest claims its alerts in one statement, so they share `sent_at`: the distinct
      // values are the emails sent. Claims of a send not (yet) confirmed do not count.
      const { data, error } = await db
        .from("admin_alert_emails")
        .select("sent_at")
        .eq("day", day)
        .eq("sent", true)
        .limit(1000);
      if (error) throw new Error("admin_alert_emails");
      return new Set((data ?? []).map((row) => String(row.sent_at))).size;
    },
    async domainUsage(day) {
      const [from, to] = saoPauloRange(`${day.slice(0, 7)}-01`, day);
      const [active, month, alerts] = await Promise.all([
        db
          .from("domain_orders")
          .select("id", { count: "exact", head: true })
          .in("state", ["active", "expiring"]),
        db
          .from("domain_orders")
          .select("price_usd")
          .gte("registered_at", from)
          .lt("registered_at", to),
        db
          .from("domain_orders")
          .select("id", { count: "exact", head: true })
          .not("alert", "is", null),
      ]);
      if (active.error || month.error || alerts.error) throw new Error("domain_orders");
      const rows = month.data ?? [];
      const priced = rows.filter((row) => row.price_usd !== null);
      const monthUsd = priced.reduce((sum, row) => sum + Number(row.price_usd), 0);
      return {
        active: active.count ?? 0,
        monthUsd,
        unpriced: rows.length - priced.length,
        alerts: alerts.count ?? 0,
      };
    },
    async stripeLivePaidInMonth(day) {
      const [from, to] = saoPauloRange(`${day.slice(0, 7)}-01`, day);
      const { count, error } = await db
        .from("payments")
        .select("id", { count: "exact", head: true })
        .eq("provider", "stripe")
        .eq("livemode", true)
        // A payment refunded later was approved too.
        .in("status", ["paid", "refunded"])
        .gte("paid_at", from)
        .lt("paid_at", to);
      if (error) throw new Error("payments");
      return count ?? 0;
    },
    async save(rows, gaps) {
      const at = new Date().toISOString();
      const table = () => db.from("service_usage_snapshots");
      if (rows.length > 0) {
        const { error } = await table().upsert(
          rows.map((row) => ({
            service: row.service,
            metric: row.metric,
            day: row.day,
            value: row.value,
            limit_value: row.limit,
            cost_usd: row.costUsd,
            quality: row.quality,
            missing_reason: null,
            collected_at: at,
          })),
          { onConflict: "service,metric,day" },
        );
        if (error) throw new Error("service_usage_snapshots");
      }
      if (gaps.length > 0) {
        // Never over a value read earlier the same day.
        const { error } = await table().upsert(
          gaps.map((gap) => ({
            service: gap.service,
            metric: gap.metric,
            day: gap.day,
            value: null,
            quality: null,
            missing_reason: gap.reason,
            collected_at: at,
          })),
          { onConflict: "service,metric,day", ignoreDuplicates: true },
        );
        if (error) throw new Error("service_usage_snapshots");
      }
    },
  };
}

/** Every collector, with the secrets from the environment (server only). */
export function collectorsFromEnv(
  readers: UsageReaders,
  env: Record<string, string | undefined> = process.env,
  fetcher: typeof fetch = fetch,
): ServiceCollector[] {
  return [
    aiCollector(readers),
    supabaseCollector(readers),
    cloudflareCollector({
      accountId: env.CLOUDFLARE_ACCOUNT_ID,
      token: env.CLOUDFLARE_ANALYTICS_API_TOKEN,
      fetch: (url, init) => fetcher(url, init),
      readers,
    }),
    jobsCollector(readers),
    resendCollector(readers),
    vercelCollector(),
    domainsCollector(readers),
    paymentsCollector(readers, env),
  ];
}

/** One full collection for today (São Paulo), with the platform's database and environment. */
export async function collectServiceUsage(
  db: SupabaseClient,
  env: Record<string, string | undefined> = process.env,
): Promise<CollectionAnswer> {
  const readers = supabaseReaders(db);
  return runServiceCollection(readers, collectorsFromEnv(readers, env), saoPauloDay());
}

/** Settings the panel names as missing (never their values). */
export function missingSettings(env: Record<string, string | undefined> = process.env): string[] {
  const missing: string[] = [];
  if (!env.CLOUDFLARE_ANALYTICS_API_TOKEN || !env.CLOUDFLARE_ACCOUNT_ID) {
    missing.push("cloudflare_analytics");
  }
  if (!stripeLive(env)) missing.push("stripe_live");
  return missing;
}
