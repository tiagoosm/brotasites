import { NextResponse } from "next/server";
import { emailTeamAlerts } from "@/lib/server/alert-email";
import { cronAuthorized } from "@/lib/server/cron-auth";
import { collectServiceUsage } from "@/lib/server/services/run";
import { getAdminSupabase } from "@/lib/supabase/admin";

// E52 PR 3: the daily collection of service usage, for the Trigger.dev schedule (service-usage).
// The Vercel cron runs the same collection inside /api/cron/keep-alive. Then (PR 4) the team's
// alert email. Bearer CRON_SECRET only.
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
  // E52 PR 4: then the team's alerts, at most one email per alert per day (lib/server/alert-email).
  const alerts = await emailTeamAlerts(db).catch(() => {
    console.warn("api/cron/services: alerts_failed");
    return null;
  });
  if (!answer)
    return NextResponse.json({ error: "unavailable", alerts }, { status: 503, headers: noStore });
  return NextResponse.json({ ...answer, alerts }, { headers: noStore });
}
