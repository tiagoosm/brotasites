import { type AnalyticsRow, analyticsOf, firstDayOf } from "@/lib/admin/analytics";
import { saoPauloDay } from "@/lib/admin/services";
import { parsePeriod } from "@/lib/admin/trends";
import { requireAdmin, teamRpcError } from "@/lib/server/admin";
import { json } from "@/lib/server/guard";
import { syncSiteVisits } from "@/lib/server/site-visits";

// Panel step 4, "Análises". The client sites' last days are copied from Cloudflare first; when
// that fails, the numbers saved before are shown and the page says so. Team only, checked here
// and again in the database.
export async function GET(request: Request) {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  const period = parsePeriod(new URL(request.url).searchParams.get("periodo"));
  const today = saoPauloDay();
  const siteVisits = await syncSiteVisits(admin.db, process.env, today);
  const { data, error } = await admin.session.rpc("admin_analytics", {
    p_first: firstDayOf(period, today),
  });
  if (error) return teamRpcError(error.message);
  return json({ ...analyticsOf(data as AnalyticsRow, period, today), siteVisitsState: siteVisits });
}
