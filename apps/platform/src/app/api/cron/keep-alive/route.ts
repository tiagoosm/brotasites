import { NextResponse } from "next/server";
import { domainsConfig } from "@/config/domains";
import { saoPauloDay } from "@/lib/admin/services";
import { domainProvider } from "@/lib/domains/provider";
import { emailTeamAlerts } from "@/lib/server/alert-email";
import { runIdleCleanup } from "@/lib/server/cleanup";
import { cronAuthorized } from "@/lib/server/cron-auth";
import { runManagedDomainOrders } from "@/lib/server/domain-order-routine";
import { runDomainRoutine } from "@/lib/server/domains";
import { renewalRoutineDeps, runRenewalRoutine } from "@/lib/server/renewal-routine";
import { supabaseRoutineLock, withRoutineLock } from "@/lib/server/routine-lock";
import { collectServiceUsage } from "@/lib/server/services/run";
import { syncSiteVisits } from "@/lib/server/site-visits";
import { runScheduledDeletions } from "@/lib/server/takedown";
import { getAdminSupabase } from "@/lib/supabase/admin";

// Keeps the Supabase project awake. Supabase pauses Free plan projects that get too few
// database queries over a week ("a few user requests to the database each day" is enough,
// docs/hosting.md). Vercel Cron calls this once a day (vercel.json) with the CRON_SECRET as a
// bearer token; anyone else gets 401. It counts rows, then (E24) runs the daily cleanup of
// unpaid sites left idle (lib/server/cleanup.ts) and (E25) the checks of client domains still
// waiting, for up to 7 days (lib/server/domains.ts), and (E42) the scheduled deletions that are
// due (lib/server/takedown.ts), and (E51) the managed domains' orders
// (lib/server/domain-orders.ts, also at /api/cron/domain-orders), and (E52) the services' usage
// (lib/server/services, also at /api/cron/services), and the team's alert email
// (lib/server/alert-email), and (E54) the renewal's notices, grace and offline
// (lib/server/renewal-routine.ts): one schedule for all.

const TABLES = ["sites", "profiles", "notifications"] as const;

export async function GET(request: Request) {
  const noStore = { "cache-control": "no-store" };
  if (!cronAuthorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  }
  const supabase = getAdminSupabase();
  if (!supabase) {
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: noStore });
  }
  // Several separate queries, each one a real query in the database.
  const results = await Promise.all(
    TABLES.map(async (table) => {
      const { count, error } = await supabase
        .from(table)
        .select("*", { count: "exact", head: true });
      return { table, ok: !error, count: count ?? null };
    }),
  );
  const ok = results.every((result) => result.ok);
  const cleanup = await runIdleCleanup(supabase, {
    log: (message) => console.warn(message),
  }).catch((error: unknown) => {
    console.warn(`cleanup failed: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  });
  // E42: deletions the owner or the team scheduled that are due (before the domain routine, so
  // the domains of the sites deleted now are purged in this same run).
  const deletions = await runScheduledDeletions(supabase, {
    log: (message) => console.warn(message),
  }).catch((error: unknown) => {
    console.warn(
      `scheduled deletions failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  });
  // E43: audit rows past 5 years (CDC art. 27) and address holds that expired.
  const purge = await supabase.rpc("server_purge_expired_records");
  if (purge.error) console.warn(`record purge failed: ${purge.error.message}`);
  const records = purge.error ? null : (purge.data as { audits: number; holds: number });
  const domains = await runDomainRoutine(supabase, domainProvider()).catch((error: unknown) => {
    console.warn(`domain checks failed: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  });
  // E51: managed domains, under the same lock as the 15-minute run (E54 PR 3): while that run
  // holds it, this one skips. A failure reports null.
  const orders = await withRoutineLock(
    supabaseRoutineLock(supabase),
    "domain_orders",
    domainsConfig.routineLockMinutes,
    () => runManagedDomainOrders(supabase),
  )
    .then((run) => (run.ran ? run.result : { skipped: "locked" as const }))
    .catch(() => {
      console.warn("orders: routine_failed");
      return null;
    });
  // E54: renewal notices, grace and offline (before the alerts, which may report on them).
  const renewals = await runRenewalRoutine(
    renewalRoutineDeps(supabase, (message) => console.warn(message)),
  ).catch(() => {
    console.warn("renewals: routine_failed");
    return null;
  });
  // E52: the day's usage of each service, for the team panel (also /api/cron/services).
  const services = await collectServiceUsage(supabase).catch(() => {
    console.warn("services: collect_failed");
    return null;
  });
  // The client sites' visits, and what is left of yesterday's visitor codes (panel step 4).
  const siteVisits = await syncSiteVisits(supabase, process.env, saoPauloDay());
  const codes = await supabase.rpc("server_visit_salt");
  if (codes.error) console.warn("visits: codes_not_purged");
  // E52 PR 4: the team's alerts, after everything above changed them; one email per alert per day.
  const alerts = await emailTeamAlerts(supabase).catch(() => {
    console.warn("alerts: email_failed");
    return null;
  });
  return NextResponse.json(
    {
      ok,
      at: new Date().toISOString(),
      queries: results.map(({ table, ok }) => ({ table, ok })),
      cleanup,
      deletions,
      records,
      domains,
      orders,
      renewals,
      services,
      siteVisits,
      alerts,
    },
    { status: ok ? 200 : 502, headers: noStore },
  );
}
