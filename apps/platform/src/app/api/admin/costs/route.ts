import { z } from "zod";
import { aiBudget } from "@/lib/admin/budget";
import { TYPED_SERVICES } from "@/lib/admin/spending";
import { adminErrors, requireAdmin, teamRpcError } from "@/lib/server/admin";
import { recordAdminAction } from "@/lib/server/audit";
import { clientIp, guardErrors, json, limitKey, refuse } from "@/lib/server/guard";
import { rulesFor, withinLimits } from "@/lib/server/rate-limit";
import { type SpendingRow, spendingFromDb } from "@/lib/server/spending";

// Team panel, costs (E24): the last 30 days of the AI, and the month's spending of every service.
// The month is read apart: without it the page still shows the 30 days.
export async function GET() {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  const budget = aiBudget();
  const [costs, month] = await Promise.all([
    admin.session.rpc("admin_costs", { p_days: 30 }),
    admin.session.rpc("admin_spending", { p_limit: budget.maxPerAccountUsd }),
  ]);
  if (costs.error) return teamRpcError(costs.error.message);
  if (month.error) console.warn("api/admin/costs: spending_failed");
  return json({
    costs: costs.data,
    budget,
    month: month.error
      ? null
      : {
          ...(await spendingFromDb(admin.db, month.data as SpendingRow)),
          byDayTask: month.data.byDayTask,
          accounts: month.data.accounts,
          fixedCosts: month.data.fixedCosts,
        },
  });
}

const typed = z
  .object({
    service: z.string().refine((id) => (TYPED_SERVICES as string[]).includes(id)),
    // Null clears it: the service goes back to "sem dados".
    amount: z.number().min(0).max(100_000).nullable(),
    currency: z.enum(["usd", "brl"]),
  })
  .strict();

/** The monthly cost of a service with no API to read it, from this month on. */
export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if ("error" in admin) return admin.error;
  if (!(await withinLimits(rulesFor("admin", clientIp(request), admin.userId, limitKey)))) {
    return refuse(429, guardErrors.rateLimited);
  }
  const parsed = typed.safeParse(await request.json().catch(() => undefined));
  if (!parsed.success) return refuse(400, adminErrors.badRequest);
  const { service, amount, currency } = parsed.data;
  const { data, error } = await admin.session.rpc("admin_set_fixed_cost", {
    p_service: service,
    p_amount: amount,
    p_currency: currency,
  });
  if (error) return teamRpcError(error.message);
  await recordAdminAction(admin.db, admin.userId, {
    action: "fixed_cost_set",
    targetKind: "system",
    targetId: service,
    detail: amount === null ? { service, state: "cleared" } : { service, amount, currency },
  });
  return json({ ok: true, result: data });
}
