import { z } from "zod";
import { adminErrors, requireAdmin } from "@/lib/server/admin";
import { recordAdminAction } from "@/lib/server/audit";
import { setPause } from "@/lib/server/generation-pause";
import { clientIp, guardErrors, json, limitKey, refuse } from "@/lib/server/guard";
import { collectSystem, startWaitingJobs } from "@/lib/server/health";
import { rulesFor, withinLimits } from "@/lib/server/rate-limit";
import { errors, fail } from "@/lib/server/session";

// E52 PR 6, "Sistema": health checks, the generation pause and the latest team actions.
// Pausing asks for a reason and a confirmation; lifting it starts the jobs that waited.

export async function GET() {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  return json(await collectSystem(admin.db, admin.session, admin.userId));
}

const change = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("pause"),
      reason: z.string().trim().min(3).max(300),
      confirm: z.literal(true),
    })
    .strict(),
  z.object({ action: z.literal("resume"), confirm: z.literal(true) }).strict(),
]);

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if ("error" in admin) return admin.error;
  if (!(await withinLimits(rulesFor("admin", clientIp(request), admin.userId, limitKey)))) {
    return refuse(429, guardErrors.rateLimited);
  }
  const parsed = change.safeParse(await request.json().catch(() => undefined));
  if (!parsed.success) return refuse(400, adminErrors.badRequest);
  const body = parsed.data;
  const paused = body.action === "pause";
  let changed: boolean;
  try {
    changed = await setPause(admin.db, {
      paused,
      adminId: admin.userId,
      reason: body.action === "pause" ? body.reason : undefined,
    });
  } catch {
    return fail(503, errors.unavailable);
  }
  if (changed) {
    await recordAdminAction(admin.db, admin.userId, {
      action: paused ? "generation_pause" : "generation_resume",
      targetKind: "system",
    });
  }
  const started = !paused && changed ? await startWaitingJobs(admin.db) : 0;
  return json({ paused, changed, started });
}
