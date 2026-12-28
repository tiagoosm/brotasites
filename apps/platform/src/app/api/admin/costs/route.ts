import { aiBudget } from "@/lib/admin/budget";
import { requireAdmin, teamRpcError } from "@/lib/server/admin";
import { json } from "@/lib/server/guard";

// Team panel, costs of the last 30 days (E24).
export async function GET() {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  const costs = await admin.session.rpc("admin_costs", { p_days: 30 });
  if (costs.error) return teamRpcError(costs.error.message);
  return json({ costs: costs.data, budget: aiBudget() });
}
