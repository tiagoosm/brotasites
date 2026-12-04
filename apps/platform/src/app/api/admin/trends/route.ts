import { saoPauloDay } from "@/lib/admin/services";
import { parsePeriod } from "@/lib/admin/trends";
import { requireAdmin } from "@/lib/server/admin";
import { json } from "@/lib/server/guard";
import { errors, fail } from "@/lib/server/session";
import { trendsFromDb } from "@/lib/server/trends";

// E52 PR 5: revenue, costs, profit, funnel and quality per day, week or month (São Paulo time).
// Team only, checked on every request.
export async function GET(request: Request) {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  const period = parsePeriod(new URL(request.url).searchParams.get("periodo"));
  try {
    return json(await trendsFromDb(admin.db, period, saoPauloDay()));
  } catch {
    console.warn("api/admin/trends: read_failed");
    return fail(503, errors.unavailable);
  }
}
