import {
  needsTeam,
  PRODUCTION_STATUSES,
  sortPipeline,
  stageBand,
  stageSince,
} from "@/lib/admin/pipeline";
import { type PipelineRow, sumBySite } from "@/lib/admin/sites";
import { failuresBySite } from "@/lib/job-failures";
import { adminErrors, requireAdmin } from "@/lib/server/admin";
import { ownerEmails } from "@/lib/server/admin-owners";
import { json, refuse } from "@/lib/server/guard";
import { errors } from "@/lib/server/session";

// Sites > "Em produção" and "Precisam de atenção" (E52): one read of the sites on the way and the
// failed ones, then each stage's time and band (lib/admin/pipeline), the AI cost, the rounds and
// the newest failure in plain words (lib/job-failures, masked). A side read that fails is named in
// "unreadable" and its column shows "sem dados", never 0.

const VIEWS = ["production", "attention"] as const;
const LIMIT = 200;
const RETRYABLE = ["needs_attention", "failed"];

export async function GET(request: Request) {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  const view = new URL(request.url).searchParams.get("view") as (typeof VIEWS)[number];
  if (!VIEWS.includes(view)) return refuse(400, adminErrors.badRequest);
  const { db } = admin;

  const { data, error } = await db
    .from("sites")
    .select(
      "id, owner_id, subdomain, status, direction_rounds, status_changed_at, updated_at, site_configs(name:draft->business->>name)",
    )
    .in("status", [...PRODUCTION_STATUSES, ...RETRYABLE])
    .order("updated_at", { ascending: true })
    .limit(LIMIT);
  if (error) return refuse(500, errors.unavailable);

  const now = Date.now();
  const sites = (data ?? [])
    .map((row) => {
      const since = stageSince({
        statusChangedAt: (row.status_changed_at as string | null) ?? null,
        updatedAt: row.updated_at as string,
      });
      return { row, since, band: stageBand(row.status as string, since.at, now) };
    })
    .filter(({ row, band }) =>
      view === "production"
        ? (PRODUCTION_STATUSES as readonly string[]).includes(row.status as string)
        : needsTeam({ status: row.status as string, band }),
    );
  const ids = sites.map(({ row }) => row.id as string);

  const unreadable: string[] = [];
  const note = (label: string, code: string) => {
    unreadable.push(label);
    console.error(`[admin/sites/pipeline] could not read "${label}": ${code}`);
  };
  const [calls, jobs, owners] = await Promise.all([
    ids.length
      ? db.from("ai_calls").select("site_id, cost_usd").in("site_id", ids)
      : Promise.resolve({ data: [], error: null }),
    ids.length
      ? db
          .from("jobs")
          .select(
            "id, site_id, kind, status, attempts, error, payload, created_at, started_at, finished_at",
          )
          .in("site_id", ids)
          .eq("status", "failed")
          .order("created_at", { ascending: false })
          .limit(LIMIT * 2)
      : Promise.resolve({ data: [], error: null }),
    ownerEmails(
      db,
      sites.map(({ row }) => row.owner_id as string),
    ),
  ]);
  if (calls.error) note("custo de IA", (calls.error as { code?: string }).code ?? "error");
  if (jobs.error) note("falhas", (jobs.error as { code?: string }).code ?? "error");
  const costs = calls.error
    ? null
    : sumBySite((calls.data ?? []) as { site_id: string | null; cost_usd: number | string }[]);
  const failures = jobs.error
    ? null
    : failuresBySite((jobs.data ?? []) as Parameters<typeof failuresBySite>[0]);

  const rows: PipelineRow[] = sites.map(({ row, since, band }) => {
    const id = row.id as string;
    const config = Array.isArray(row.site_configs) ? row.site_configs[0] : row.site_configs;
    return {
      id,
      subdomain: (row.subdomain as string | null) ?? null,
      name: ((config as { name?: string | null } | null)?.name ?? null) || null,
      status: row.status as string,
      since: since.at,
      sinceEstimated: since.estimated,
      band,
      aiCostUsd: costs ? (costs.get(id) ?? 0) : null,
      rounds: (row.direction_rounds as number | null) ?? 0,
      lastFailure: failures?.get(id) ?? null,
      ownerEmail: owners.get(row.owner_id as string) ?? null,
      canRetry: RETRYABLE.includes(row.status as string),
    };
  });
  return json({ rows: sortPipeline(rows), unreadable });
}
