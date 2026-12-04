import { requireAdmin } from "@/lib/server/admin";
import { json } from "@/lib/server/guard";
import { collectToday } from "@/lib/server/today";

// "Hoje" (E52): the team's action queue (lib/server/today.ts).
export async function GET() {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  return json(await collectToday(admin.db));
}
