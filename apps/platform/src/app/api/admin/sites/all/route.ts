import { z } from "zod";
import { ALL_STATUSES, searchScope } from "@/lib/admin/all-sites";
import { adminErrors, requireAdmin } from "@/lib/server/admin";
import { loadAllSites } from "@/lib/server/admin-all-sites";
import { json, refuse } from "@/lib/server/guard";
import { errors } from "@/lib/server/session";

// Sites > "Todos": every site, drafts included. POST, so a client's e-mail typed in the search
// never lands in an address or an access log.

const body = z
  .object({
    q: z.string().max(120),
    status: z.enum(["", ...ALL_STATUSES]),
    page: z.number().int().min(0).max(5000),
  })
  .strict();

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if ("error" in admin) return admin.error;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(400, adminErrors.badRequest);
  if (parsed.data.q.trim() && !searchScope(parsed.data.q))
    return refuse(400, "Digite pelo menos 2 letras ou números para buscar.");
  try {
    return json(await loadAllSites(admin.db, admin.session, parsed.data));
  } catch (caught) {
    console.error(`[admin/sites/all] ${caught instanceof Error ? caught.message : "error"}`);
    return refuse(500, errors.unavailable);
  }
}
