import type { SupabaseClient } from "@supabase/supabase-js";
import { type HealthCheck, healthChecks } from "@/lib/admin/health";
import { AUDIT_LABELS, type AuditAction } from "@/lib/server/audit";
import { generationStatus } from "@/lib/server/generation";
import { PAUSED_KINDS, type PauseState, readPause } from "@/lib/server/generation-pause";
import { triggerJob } from "@/lib/server/jobs";
import { runningCutoff, STUCK_JOB_MINUTES } from "@/lib/stuck-job";

// The "Sistema" page's reads (E52 PR 6). Each source is read on its own: one that fails is
// passed on as unreadable (undefined), never as a zero.

export interface AuditRow {
  id: number;
  at: string;
  action: string;
  label: string;
  /** "Você" or "Equipe (abcd1234)": the member, never an e-mail. */
  who: string;
  targetKind: string | null;
  targetId: string | null;
  detail: Record<string, unknown>;
}

export interface SystemAnswer {
  checks: HealthCheck[];
  pause: (PauseState & { byYou: boolean }) | null;
  audit: AuditRow[] | null;
}

async function quietly<T>(read: () => Promise<T>): Promise<T | undefined> {
  try {
    return await read();
  } catch {
    return undefined;
  }
}

export function who(adminId: string | null, viewer: string): string {
  if (!adminId) return "Conta removida";
  return adminId === viewer ? "Você" : `Equipe (${adminId.slice(0, 8)})`;
}

export function auditRow(row: Record<string, unknown>, viewer: string): AuditRow {
  const action = String(row.action);
  return {
    id: Number(row.id),
    at: String(row.created_at),
    action,
    label: AUDIT_LABELS[action as AuditAction] ?? action,
    who: who((row.admin_id as string | null) ?? null, viewer),
    targetKind: (row.target_kind as string | null) ?? null,
    targetId: (row.target_id as string | null) ?? null,
    detail: (row.detail as Record<string, unknown>) ?? {},
  };
}

async function stuckJobs(db: SupabaseClient): Promise<number> {
  const since = new Date(Date.now() - STUCK_JOB_MINUTES * 60_000).toISOString();
  const [queued, running] = await Promise.all([
    db
      .from("jobs")
      .select("id", { count: "exact", head: true })
      .eq("status", "queued")
      .lt("created_at", since),
    db
      .from("jobs")
      .select("id", { count: "exact", head: true })
      .eq("status", "running")
      .or(
        `started_at.lt.${runningCutoff()},and(started_at.is.null,created_at.lt.${runningCutoff()})`,
      ),
  ]);
  if (queued.error || running.error) throw new Error("jobs");
  return (queued.count ?? 0) + (running.count ?? 0);
}

export async function readAudit(
  db: SupabaseClient,
  viewer: string,
  limit = 50,
): Promise<AuditRow[]> {
  const { data, error } = await db
    .from("admin_audit")
    .select("id, admin_id, action, target_kind, target_id, detail, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error("audit");
  return (data ?? []).map((row) => auditRow(row as Record<string, unknown>, viewer));
}

export async function collectSystem(
  db: SupabaseClient,
  session: SupabaseClient,
  viewer: string,
  env: Record<string, string | undefined> = process.env,
): Promise<SystemAnswer> {
  const [database, stuck, newest, secondFactor, pause, audit] = await Promise.all([
    quietly(async () => {
      const { error } = await db.from("team_settings").select("id").limit(1);
      if (error) throw error;
      return true;
    }),
    quietly(() => stuckJobs(db)),
    quietly(async () => {
      const { data, error } = await db
        .from("service_usage_snapshots")
        .select("collected_at")
        .order("collected_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data?.collected_at as string | undefined) ?? null;
    }),
    quietly(async () => {
      const { data, error } = await session.rpc("second_factor_required");
      if (error || typeof data !== "boolean") throw new Error("second factor");
      return data;
    }),
    readPause(db).catch(() => null),
    quietly(() => readAudit(db, viewer)),
  ]);
  const checks = healthChecks({
    database: database === true,
    generation: generationStatus(env),
    stuckJobs: stuck,
    lastCollection: newest,
    env,
    secondFactor,
    pause,
  });
  return {
    checks,
    pause: pause ? { ...pause, byYou: pause.by === viewer } : null,
    audit: audit ?? null,
  };
}

/** After the pause is lifted: starts the jobs that waited (at most `limit`). */
export async function startWaitingJobs(db: SupabaseClient, limit = 100): Promise<number> {
  const { data, error } = await db
    .from("jobs")
    .select("id")
    .eq("status", "queued")
    .in("kind", [...PAUSED_KINDS])
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) return 0;
  let started = 0;
  for (const row of data ?? []) {
    if (await triggerJob(row.id as string)) started += 1;
  }
  return started;
}
