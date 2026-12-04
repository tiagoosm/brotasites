import { tooSoon } from "@/lib/admin/services";
import { requireAdmin } from "@/lib/server/admin";
import { recordAdminAction } from "@/lib/server/audit";
import { json, refuse } from "@/lib/server/guard";
import { collectServiceUsage } from "@/lib/server/services/run";
import { errors, fail } from "@/lib/server/session";

// E52 PR 3: "Atualizar agora". Runs the collection on demand, at most once every 5 minutes (each
// run calls Cloudflare's API); the newest snapshot's time is the lock.
export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if ("error" in admin) return admin.error;
  const { data: newest, error } = await admin.db
    .from("service_usage_snapshots")
    .select("collected_at")
    .order("collected_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return fail(503, errors.unavailable);
  if (tooSoon(newest?.collected_at ?? null)) return refuse(429, "too_soon");
  const answer = await collectServiceUsage(admin.db).catch(() => {
    console.warn("api/admin/services/refresh: collect_failed");
    return null;
  });
  if (!answer) return fail(503, errors.unavailable);
  await recordAdminAction(admin.db, admin.userId, {
    action: "services_refresh",
    targetKind: "system",
  });
  return json(answer);
}
