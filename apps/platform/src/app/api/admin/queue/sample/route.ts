import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server/admin";

// E56 PR 3: the review queue's sampling list. Sites released with no person (REVIEW_POLICY) whose
// reviewer opinion stayed below the bar ("sampled" on the stored report), last 30 days. A person
// may look at them afterwards; nothing here holds a site.

const DAYS = 30;

interface SampleRow {
  site_id: string;
  created_at: string;
  report: {
    agentScore?: number;
    cascade?: { stage?: number };
    findings?: { origin?: string; message?: string }[];
  } | null;
  sites: {
    status?: string;
    site_configs?: { draft?: { business?: { name?: string } } } | { draft?: unknown }[];
  } | null;
}

export async function GET() {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
  const { data, error } = await admin.db
    .from("review_reports")
    .select("site_id, created_at, report, sites(status, site_configs(draft))")
    .eq("report->>sampled", "true")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    console.error(`admin sample list: ${error.message}`);
    return NextResponse.json(
      { error: "Não foi possível carregar a lista agora." },
      { status: 503 },
    );
  }
  // A site built again appears once, with its newest report.
  const seen = new Set<string>();
  const rows = ((data ?? []) as SampleRow[]).filter((row) => {
    if (seen.has(row.site_id)) return false;
    seen.add(row.site_id);
    return true;
  });
  return NextResponse.json(
    rows.map((row) => {
      const configs = row.sites?.site_configs;
      const config = Array.isArray(configs) ? configs[0] : configs;
      const draft = config?.draft as { business?: { name?: string } } | undefined;
      return {
        siteId: row.site_id,
        name: draft?.business?.name ?? null,
        status: row.sites?.status ?? null,
        agentScore: row.report?.agentScore ?? null,
        stage: row.report?.cascade?.stage ?? null,
        notes: (row.report?.findings ?? [])
          .filter((finding) => finding.origin === "agent" && finding.message)
          .map((finding) => finding.message as string)
          .slice(0, 3),
        at: row.created_at,
      };
    }),
    { headers: { "cache-control": "private, no-store" } },
  );
}
