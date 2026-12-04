import { z } from "zod";
import { domainsConfig } from "@/config/domains";
import { adminErrors, requireAdmin, teamRpcError } from "@/lib/server/admin";
import { recordAdminAction } from "@/lib/server/audit";
import { json, refuse } from "@/lib/server/guard";

// Team panel, managed domains (E51 part 4). Reading: every order with its alert and cost, and
// the totals. Acting: try again now, mark an alert handled, the holder confirmed the ICANN
// email, or cancel an order before anything was paid. The database checks the role again and
// records who did what (domain_order_events).

export async function GET() {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  const { data, error } = await admin.session.rpc("admin_domain_orders");
  if (error) return teamRpcError(error.message);
  return json({
    ...(data as Record<string, unknown>),
    lifecycle: domainsConfig.lifecycle,
  });
}

const action = z
  .object({
    id: z.string().uuid(),
    action: z.enum(["retry", "resolve", "verified", "cancel"]),
  })
  .strict();

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if ("error" in admin) return admin.error;
  const parsed = action.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(400, adminErrors.badRequest);
  const { data, error } = await admin.session.rpc("admin_domain_order_act", {
    p_id: parsed.data.id,
    p_action: parsed.data.action,
  });
  if (error?.message.includes("bad_transition")) {
    return refuse(409, "Essa ação não vale para o estado atual do pedido. Atualize a página.");
  }
  if (error) return teamRpcError(error.message);
  await recordAdminAction(admin.db, admin.userId, {
    action: "domain_order",
    targetKind: "domain_order",
    targetId: parsed.data.id,
    detail: { step: parsed.data.action },
  });
  return json({ order: data });
}
