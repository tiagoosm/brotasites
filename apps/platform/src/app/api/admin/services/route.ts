import { requireAdmin } from "@/lib/server/admin";
import { json } from "@/lib/server/guard";
import { loadServicesView } from "@/lib/server/services/view";
import { errors, fail } from "@/lib/server/session";

// E52: the "Serviços" page. The last 30 days of snapshots, shaped per service and metric.
export async function GET() {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  try {
    return json(await loadServicesView(admin.db));
  } catch {
    console.warn("api/admin/services: read_failed");
    return fail(503, errors.unavailable);
  }
}
