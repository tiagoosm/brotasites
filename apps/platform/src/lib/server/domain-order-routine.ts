import type { SupabaseClient } from "@supabase/supabase-js";
import { registrantFromEnv } from "@/lib/domains/registrant";
import { registrarFor } from "@/lib/domains/registrar";
import { zoneHosting } from "@/lib/domains/zone-hosting";
import {
  type OrderRoutineResult,
  runDomainOrderRoutine,
  supabaseOrderStore,
} from "./domain-orders";
import { hostingKv } from "./domains";
import { republishSite } from "./republish";

/** The order routine with the real dependencies (each one simulated unless configured live). */
export function runManagedDomainOrders(db: SupabaseClient): Promise<OrderRoutineResult> {
  return runDomainOrderRoutine({
    store: supabaseOrderStore(db),
    registrarFor: (domain) => registrarFor(domain),
    registrant: () => registrantFromEnv(),
    hosting: zoneHosting(),
    kv: hostingKv,
    republish: async (siteId) => {
      await republishSite(db, siteId);
    },
  });
}
