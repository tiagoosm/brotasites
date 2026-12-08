import { NextResponse } from "next/server";
import { domainsConfig } from "@/config/domains";
import { cronAuthorized } from "@/lib/server/cron-auth";
import { runManagedDomainOrders } from "@/lib/server/domain-order-routine";
import { supabaseRoutineLock, withRoutineLock } from "@/lib/server/routine-lock";
import { getAdminSupabase } from "@/lib/supabase/admin";

// The managed domains' routine (E51 part 2), on its own so it runs more often than the daily
// keep-alive (which also runs it): Trigger.dev calls it every 15 minutes (E54 PR 3, apps/jobs,
// domain-orders) with the CRON_SECRET as a bearer token; anyone else gets 401. One run at a time
// (routine_runs): a call while another run holds the lock moves nothing. Each run moves at most
// domainsConfig.routineBatch orders.

/**
 * Vercel stops the run after this many seconds. Kept far under the lock (routineLockMinutes, 10)
 * so a stopped run never overlaps the next one. 60 s fits the Hobby plan with or without Fluid
 * compute (to verify on vercel.com/docs/functions/configuring-functions/duration).
 */
export const maxDuration = 60;

export async function GET(request: Request) {
  const noStore = { "cache-control": "no-store" };
  if (!cronAuthorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  }
  const supabase = getAdminSupabase();
  if (!supabase) {
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: noStore });
  }
  try {
    const run = await withRoutineLock(
      supabaseRoutineLock(supabase),
      "domain_orders",
      domainsConfig.routineLockMinutes,
      () => runManagedDomainOrders(supabase),
    );
    if (!run.ran) return NextResponse.json({ ok: true, skipped: "locked" }, { headers: noStore });
    return NextResponse.json({ ok: true, orders: run.result }, { headers: noStore });
  } catch {
    // A fixed answer: the error's message can name tables or data.
    console.warn("api/cron/domain-orders: routine_failed");
    return NextResponse.json(
      { ok: false, error: "routine_failed" },
      { status: 503, headers: noStore },
    );
  }
}
