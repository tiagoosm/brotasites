import { stuckAfterMinutes } from "@/config/admin";
import {
  needsTeam,
  PRODUCTION_STATUSES,
  sortPipeline,
  stageBand,
  stageSince,
} from "@/lib/admin/pipeline";
import type { PipelineRow } from "@/lib/admin/sites";
import { failuresBySite, type JobRow } from "@/lib/job-failures";
import { adminErrors, requireAdmin } from "@/lib/server/admin";
import { ownerEmails } from "@/lib/server/admin-owners";
import { json, refuse } from "@/lib/server/guard";
import { errors } from "@/lib/server/session";

// Sites > "Em produção" and "Precisam de atenção" (E52). Each view filters in SQL, so a long list
// of one kind never pushes another out: "attention" reads the sites that need the team and, per
// stage with a limit (config/admin.ts), the ones past it. At most LIMIT rows; past that the
// answer says "truncated". The per-site facts (AI cost summed in full, newest failure) come from
// one function; a side read that fails is named in "unreadable" and its column says "sem dados".

const VIEWS = ["production", "attention"] as const;
const LIMIT = 200;
const SELECT =
  "id, owner_id, subdomain, status, status_message, direction_rounds, status_changed_at, updated_at, site_configs(name:draft->business->>name)";

type SiteRow = Record<string, unknown>;
interface Read {
  data: SiteRow[] | null;
  error: { code?: string } | null;
  count: number | null;
}

interface Facts {
  site_id: string;
  ai_cost_usd: number | string;
  job_id: string | null;
  job_kind: string | null;
  job_status: string | null;
  job_attempts: number | null;
  job_error: string | null;
  job_payload: Record<string, unknown> | null;
  job_created_at: string | null;
  job_started_at: string | null;
  job_finished_at: string | null;
}

export async function GET(request: Request) {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  const view = new URL(request.url).searchParams.get("view") as (typeof VIEWS)[number];
  if (!VIEWS.includes(view)) return refuse(400, adminErrors.badRequest);
  const { db } = admin;
  const now = Date.now();
  const sites = () => db.from("sites").select(SELECT, { count: "exact" });

  const reads: PromiseLike<Read>[] =
    view === "production"
      ? [
          sites()
            .in("status", [...PRODUCTION_STATUSES])
            .order("updated_at", { ascending: true })
            .limit(LIMIT) as unknown as PromiseLike<Read>,
        ]
      : [
          sites()
            .in("status", ["needs_attention", "failed"])
            .order("updated_at", { ascending: true })
            .limit(LIMIT) as unknown as PromiseLike<Read>,
          ...Object.entries(stuckAfterMinutes).map(([status, minutes]) => {
            const cutoff = new Date(now - (minutes ?? 0) * 60_000).toISOString();
            return sites()
              .eq("status", status)
              .or(
                `status_changed_at.lt.${cutoff},and(status_changed_at.is.null,updated_at.lt.${cutoff})`,
              )
              .order("updated_at", { ascending: true })
              .limit(LIMIT) as unknown as PromiseLike<Read>;
          }),
        ];
  const answers = await Promise.all(reads);
  if (answers.some((answer) => answer.error)) return refuse(500, errors.unavailable);
  let truncated = answers.some((answer) => (answer.count ?? 0) > (answer.data ?? []).length);

  const seen = new Set<string>();
  const found = answers
    .flatMap((answer) => answer.data ?? [])
    .filter((row) => !seen.has(row.id as string) && seen.add(row.id as string))
    .map((row) => {
      const since = stageSince({
        statusChangedAt: (row.status_changed_at as string | null) ?? null,
        updatedAt: row.updated_at as string,
      });
      return {
        row,
        since: since.at,
        estimated: since.estimated,
        band: stageBand(row.status as string, since.at, now),
      };
    })
    .filter(
      ({ row, band }) =>
        view === "production" ||
        needsTeam({
          status: row.status as string,
          band,
          statusMessage: row.status_message as string | null,
        }),
    );
  const sorted = sortPipeline(found);
  if (sorted.length > LIMIT) truncated = true;
  const shown = sorted.slice(0, LIMIT);
  const ids = shown.map(({ row }) => row.id as string);

  const unreadable: string[] = [];
  const [facts, owners] = await Promise.all([
    ids.length
      ? db.rpc("server_site_pipeline_facts", { p_site_ids: ids })
      : Promise.resolve({ data: [], error: null }),
    ownerEmails(
      db,
      shown.map(({ row }) => row.owner_id as string),
    ),
  ]);
  if (facts.error) {
    unreadable.push("custo de IA e falhas");
    console.error(
      `[admin/sites/pipeline] could not read the facts: ${(facts.error as { code?: string }).code ?? "error"}`,
    );
  }
  if (owners.failed) {
    unreadable.push("e-mails dos clientes");
    console.error("[admin/sites/pipeline] could not read some owners");
  }
  const factRows = facts.error ? null : ((facts.data ?? []) as Facts[]);
  const costs = factRows
    ? new Map(factRows.map((fact) => [fact.site_id, Number(fact.ai_cost_usd)]))
    : null;
  const failures = factRows
    ? failuresBySite(
        factRows
          .filter((fact) => fact.job_id)
          .map((fact): JobRow & { site_id: string } => ({
            site_id: fact.site_id,
            id: fact.job_id as string,
            kind: fact.job_kind ?? "",
            status: fact.job_status ?? "failed",
            attempts: fact.job_attempts,
            error: fact.job_error,
            payload: fact.job_payload,
            created_at: fact.job_created_at as string,
            started_at: fact.job_started_at,
            finished_at: fact.job_finished_at,
          })),
      )
    : null;

  const rows: PipelineRow[] = shown.map(({ row, since, estimated, band }) => {
    const id = row.id as string;
    const config = Array.isArray(row.site_configs) ? row.site_configs[0] : row.site_configs;
    return {
      id,
      subdomain: (row.subdomain as string | null) ?? null,
      name: ((config as { name?: string | null } | null)?.name ?? null) || null,
      status: row.status as string,
      since,
      sinceEstimated: estimated,
      band,
      aiCostUsd: costs ? (costs.get(id) ?? 0) : null,
      rounds: (row.direction_rounds as number | null) ?? 0,
      lastFailure: failures?.get(id) ?? null,
      ownerEmail: owners.emails.get(row.owner_id as string) ?? null,
      // Only "needs_attention" runs again (lib/retry-job); a legacy "failed" site never does.
      canRetry: row.status === "needs_attention",
    };
  });
  return json({ rows, unreadable, truncated });
}
