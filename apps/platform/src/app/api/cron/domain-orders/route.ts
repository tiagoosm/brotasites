import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runManagedDomainOrders } from "@/lib/server/domain-order-routine";
import { getAdminSupabase } from "@/lib/supabase/admin";

// The managed domains' routine (E51 part 2), on its own so it can run more often than the daily
// keep-alive (which also runs it): a scheduler calls it with the CRON_SECRET as a bearer token;
// anyone else gets 401. Each run moves at most domainsConfig.routineBatch orders.

function authorized(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: Request) {
  const noStore = { "cache-control": "no-store" };
  if (!authorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  }
  const supabase = getAdminSupabase();
  if (!supabase) {
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: noStore });
  }
  try {
    const orders = await runManagedDomainOrders(supabase);
    return NextResponse.json({ ok: true, orders }, { headers: noStore });
  } catch {
    // The table may not exist yet (migration not applied): nothing to do, nothing broken.
    return NextResponse.json({ ok: false, orders: null }, { status: 503, headers: noStore });
  }
}
