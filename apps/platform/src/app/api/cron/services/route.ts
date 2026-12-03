import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/server/cron-auth";
import { collectServiceUsage } from "@/lib/server/services/run";
import { getAdminSupabase } from "@/lib/supabase/admin";

// E52 PR 3: the daily collection of service usage, for the Trigger.dev schedule (service-usage).
// The Vercel cron runs the same collection inside /api/cron/keep-alive. Bearer CRON_SECRET only.
export async function GET(request: Request) {
  const noStore = { "cache-control": "no-store" };
  if (!cronAuthorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  }
  const db = getAdminSupabase();
  if (!db) return NextResponse.json({ error: "unavailable" }, { status: 503, headers: noStore });
  const answer = await collectServiceUsage(db).catch(() => {
    console.warn("api/cron/services: collect_failed");
    return null;
  });
  if (!answer)
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: noStore });
  return NextResponse.json(answer, { headers: noStore });
}
