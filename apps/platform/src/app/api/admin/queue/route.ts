import { NextResponse } from "next/server";
import { failuresBySite } from "@/lib/job-failures";
import { requireAdmin } from "@/lib/server/admin";

const QUEUE = ["needs_attention", "suspended"];

// The incidents: sites that stopped (E64: nothing waits for an approval), oldest first, with
// what the reviewer said.
export async function GET() {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  const { data: sites, error } = await admin.db
    .from("sites")
    .select("id, status, status_message, subdomain, updated_at, site_configs(draft)")
    .eq("schema_version", "1.2")
    .in("status", QUEUE)
    .order("updated_at", { ascending: true })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const ids = (sites ?? []).map((site) => site.id as string);
  const { data: reports } = ids.length
    ? await admin.db
        .from("review_reports")
        .select("site_id, status, created_at")
        .in("site_id", ids)
        .order("created_at", { ascending: false })
    : { data: [] };
  // Each site's AI cost and rounds of directions (E24), aggregated by the database.
  const { data: costs } = ids.length
    ? await admin.session.rpc("admin_site_costs", { p_site_ids: ids })
    : { data: {} };
  const costOf = (id: string) =>
    ((costs ?? {}) as Record<string, { costUsd: number; rounds: number }>)[id] ?? null;
  // E39: what went wrong, in a short line, for the sites that need attention.
  const attention = (sites ?? [])
    .filter((site) => site.status === "needs_attention")
    .map((site) => site.id as string);
  const { data: failedJobs } = attention.length
    ? await admin.db
        .from("jobs")
        .select("site_id, id, kind, status, error, payload, created_at, finished_at")
        .in("site_id", attention)
        .eq("status", "failed")
        .order("created_at", { ascending: false })
        .limit(200)
    : { data: [] };
  const failures = failuresBySite(failedJobs ?? []);
  const latest = new Map<string, string>();
  for (const report of reports ?? []) {
    if (!latest.has(report.site_id as string))
      latest.set(report.site_id as string, report.status as string);
  }
  return NextResponse.json(
    (sites ?? []).map((site) => {
      const config = Array.isArray(site.site_configs) ? site.site_configs[0] : site.site_configs;
      const business =
        (config?.draft as { business?: Record<string, string> } | undefined)?.business ?? {};
      return {
        id: site.id,
        status: site.status,
        statusMessage: site.status_message,
        subdomain: site.subdomain,
        updatedAt: site.updated_at,
        name: business.name ?? null,
        category: business.category ?? null,
        city: business.city ?? null,
        state: business.state ?? null,
        review: latest.get(site.id as string) ?? null,
        costUsd: costOf(site.id as string)?.costUsd ?? null,
        rounds: costOf(site.id as string)?.rounds ?? null,
        failure: failures.get(site.id as string) ?? null,
      };
    }),
    { headers: { "cache-control": "private, no-store" } },
  );
}
