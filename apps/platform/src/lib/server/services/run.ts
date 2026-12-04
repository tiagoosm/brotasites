import type { SupabaseClient } from "@supabase/supabase-js";
import type { ServiceId } from "@/config/services";
import { saoPauloDay, type UsageGap, type UsageSnapshot } from "@/lib/admin/services";
import { aiCollector } from "./ai";
import { cloudflareCollector } from "./cloudflare";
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
  return env.CLOUDFLARE_ANALYTICS_API_TOKEN && env.CLOUDFLARE_ACCOUNT_ID
    ? []
    : ["cloudflare_analytics"];
}
