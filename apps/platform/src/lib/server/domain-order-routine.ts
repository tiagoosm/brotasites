import type { SupabaseClient } from "@supabase/supabase-js";
import { registrantFromEnv } from "@/lib/domains/registrant";
import { registrarFor, registrarMode } from "@/lib/domains/registrar";
import { SimulatedZoneHosting, zoneHosting } from "@/lib/domains/zone-hosting";
import {
  type OrderRoutineResult,
  runDomainOrderRoutine,
  supabaseOrderStore,
} from "./domain-orders";
import { hostingKv } from "./domains";
import { republishSite } from "./republish";

/** The order routine with the real dependencies (each one simulated unless configured live). */
export function runManagedDomainOrders(db: SupabaseClient): Promise<OrderRoutineResult> {
  // The sandbox's domains do not exist outside it: no real zone is ever made for them.
  const hosting = registrarMode() === "sandbox" ? new SimulatedZoneHosting() : zoneHosting();
  return runDomainOrderRoutine({
    store: supabaseOrderStore(db),
    // A real registration only with the real hosting: without its token the order waits.
    registrarFor: (domain) =>
      registrarMode() === "live" && hosting.name !== "cloudflare-zone"
        ? null
        : registrarFor(domain),
    registrant: () => registrantFromEnv(),
    hosting,
    kv: hostingKv,
    republish: async (siteId) => {
      await republishSite(db, siteId);
    },
  });
}
