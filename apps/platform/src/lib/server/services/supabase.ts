import { serviceConfig } from "@/config/services";
import { overageUsd, type UsageSnapshot } from "@/lib/admin/services";
import type { ServiceCollector, UsageReaders } from "./types";

// The project's own usage (`server_supabase_usage`): database size and stored files are real;
// the people who signed in this month are an estimate of Supabase's MAU (it counts differently).
// Egress needs the Management API: not collected, "a verificar".

export function supabaseCollector(readers: Pick<UsageReaders, "supabaseUsage">): ServiceCollector {
  const config = serviceConfig("supabase");
  return {
    id: "supabase",
    async collect(day) {
      const usage = await readers.supabaseUsage();
      const values: Record<string, { value: number; quality: UsageSnapshot["quality"] }> = {
        db_bytes: { value: usage.dbBytes, quality: "real" },
        storage_bytes: { value: usage.storageBytes, quality: "real" },
        mau: { value: usage.mau, quality: "estimado" },
      };
      const snapshots: UsageSnapshot[] = [];
      for (const metric of config.metrics) {
        const found = values[metric.key];
        if (!found) continue;
        snapshots.push({
          service: "supabase",
          metric: metric.key,
          day,
          value: found.value,
          limit: metric.limit,
          costUsd: overageUsd(found.value, metric.limit, metric.overageUsdPerUnit),
          quality: found.quality,
        });
      }
      return {
        service: "supabase",
        snapshots,
        missing: [{ metric: "egress", reason: "to_verify" }],
      };
    },
  };
}
