import type { ServiceId } from "@/config/services";
import type { MissingReason, UsageGap, UsageSnapshot } from "@/lib/admin/services";

// E52 PR 3: one collector per service. Each returns the day's snapshots and names what it could
// not read (never a 0 in its place). The readers are the only database access, so collectors
// are tested without a database.

export interface Missing {
  metric: string;
  reason: Exclude<MissingReason, "no_data">;
}

export interface CollectResult {
  service: ServiceId;
  snapshots: UsageSnapshot[];
  missing: Missing[];
}

export interface ServiceCollector {
  id: ServiceId;
  /** `day` is the São Paulo date the collection is filed under (YYYY-MM-DD). */
  collect(day: string): Promise<CollectResult>;
}

export interface UsageReaders {
  /** `ai_spend` rows from `from` to `to` (inclusive). */
  aiSpend(from: string, to: string): Promise<Array<{ day: string; usd: number }>>;
  supabaseUsage(): Promise<{ dbBytes: number; storageBytes: number; mau: number }>;
  /** Client custom domains on Cloudflare for SaaS (every row but removed ones). */
  customHostnames(): Promise<number>;
  /** Values overwrite; gaps never replace a value of the same day. */
  save(rows: UsageSnapshot[], gaps: UsageGap[]): Promise<void>;
}

export type Log = (line: string) => void;
