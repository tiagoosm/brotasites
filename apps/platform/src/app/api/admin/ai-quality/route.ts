import { type QualityInput, summarizeAiQuality } from "@/lib/admin/ai-quality";
import { requireAdmin } from "@/lib/server/admin";
import { json } from "@/lib/server/guard";
import { errors, fail } from "@/lib/server/session";

// E56 PR 8, "IA e gosto" (docs/ai-and-reviewer.md, "Team panel"): the visual critic's scores,
// the review's incidents, the variety of the directions shown, the learned weights and the
// evaluator's runs, over 7, 30 or 90 days. Read only. Each report is cut to the numbers and
// check names before it is summarized: its config (the client's content) never leaves here.

const PERIODS = { "7": 7, "30": 30, "90": 90 } as const;
const MAX_REPORTS = 2000;
const MAX_DIRECTIONS = 3000;

type Row = Record<string, unknown>;
const embedded = (row: Row, key: string): Row => {
  const value = row.sites;
  const site = (Array.isArray(value) ? value[0] : value) as Row | null | undefined;
  return (site?.[key] === undefined ? {} : site) as Row;
};

/** The report's fields the panel reads; everything else (config, messages) stays behind. */
function numbersOf(report: unknown): Row {
  const body = (report ?? {}) as Row;
  const findings = Array.isArray(body.findings) ? body.findings : [];
  const cascade = (body.cascade ?? {}) as Row;
  return {
    agentScore: body.agentScore,
    criteria: body.criteria,
    escalated: body.escalated,
    belowBar: body.belowBar,
    clientFix: body.clientFix,
    cascade: {
      stage: cascade.stage,
      stages: (Array.isArray(cascade.stages) ? cascade.stages : []).map((item) => ({
        checks: (item as Row)?.checks,
      })),
    },
    findings: findings.map((finding) => ({
      check: (finding as Row)?.check,
      blocking: (finding as Row)?.blocking,
    })),
  };
}

export async function GET(request: Request) {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  const asked = new URL(request.url).searchParams.get("dias") ?? "30";
  const days = PERIODS[asked as keyof typeof PERIODS] ?? 30;
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const [reports, directions, learned, evalRuns] = await Promise.all([
    admin.db
      .from("review_reports")
      .select("site_id, status, created_at, report, sites(subdomain)")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(MAX_REPORTS),
    admin.db
      .from("site_directions")
      .select("site_id, direction, identity")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(MAX_DIRECTIONS),
    admin.db
      .from("catalog_learned_weights")
      .select("kind, ref, weight, suggested, chosen, redone, approved, updated_at")
      .eq("kind", "variant"),
    admin.db
      .from("ai_eval_runs")
      .select("created_at, spent_usd, stopped, report")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  const failed = [reports, directions, learned, evalRuns].find((result) => result.error);
  if (failed?.error) {
    console.error("[admin/ai-quality] read failed:", failed.error.message);
    return fail(503, errors.unavailable);
  }
  const reportRows = (reports.data ?? []) as Row[];
  const directionRows = (directions.data ?? []) as Row[];
  const input: QualityInput = {
    reports: reportRows.map((row) => ({
      siteId: String(row.site_id),
      subdomain: (embedded(row, "subdomain").subdomain as string | null | undefined) ?? null,
      createdAt: String(row.created_at),
      status: String(row.status),
      report: numbersOf(row.report),
    })),
    directions: directionRows.map((row) => ({
      siteId: String(row.site_id),
      direction: String(row.direction),
      identity: row.identity,
    })),
    learned: (learned.data ?? []) as QualityInput["learned"],
    evalRuns: ((evalRuns.data ?? []) as Row[]).map((row) => ({
      created_at: String(row.created_at),
      spent_usd: row.spent_usd as number | string,
      stopped: row.stopped === true,
      report: (row.report ?? {}) as Row,
    })),
    capped: reportRows.length >= MAX_REPORTS || directionRows.length >= MAX_DIRECTIONS,
  };
  return json({ days, quality: summarizeAiQuality(input) });
}
