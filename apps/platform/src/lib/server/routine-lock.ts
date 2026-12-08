import type { SupabaseClient } from "@supabase/supabase-js";

// One run at a time for a periodic routine (E54 PR 3), held in the database (routine_runs): the
// managed domains' routine runs every 15 minutes from Trigger.dev and once a day from the
// keep-alive, and two runs must never move the same orders at once. A run that dies keeps the
// lock only for `lockMinutes`; then the next run takes over. The last good run feeds the team's
// "rotina parada" alert.

export type RoutineName = "domain_orders";

export interface RoutineLockDeps {
  /** The run's id when it takes the lock; null while another run holds it. */
  start(name: RoutineName, lockMinutes: number): Promise<string | null>;
  /** Ends this run only: a late run that was taken over changes nothing. */
  finish(name: RoutineName, runId: string, ok: boolean, error: string | null): Promise<void>;
}

export async function withRoutineLock<T>(
  deps: RoutineLockDeps,
  name: RoutineName,
  lockMinutes: number,
  run: () => Promise<T>,
  log: (message: string) => void = (message) => console.warn(message),
): Promise<{ ran: true; result: T } | { ran: false }> {
  const runId = await deps.start(name, lockMinutes);
  if (!runId) return { ran: false };
  let result: T;
  try {
    result = await run();
  } catch {
    // A fixed code: the error's own message can name tables or data.
    await deps.finish(name, runId, false, "routine_failed").catch(() => {});
    throw new Error("routine_failed");
  }
  // The work is done: a failed record only delays the next run until the lock expires.
  await deps.finish(name, runId, true, null).catch(() => log(`${name}: finish_failed`));
  return { ran: true, result };
}

export function supabaseRoutineLock(db: SupabaseClient): RoutineLockDeps {
  return {
    async start(name, lockMinutes) {
      const { data, error } = await db.rpc("server_routine_start", {
        p_name: name,
        p_lock_minutes: lockMinutes,
      });
      if (error) throw new Error("routine_lock_unavailable");
      return typeof data === "string" ? data : null;
    },
    async finish(name, runId, ok, code) {
      const { error } = await db.rpc("server_routine_finish", {
        p_name: name,
        p_run_id: runId,
        p_ok: ok,
        p_error: code,
      });
      if (error) throw new Error("routine_lock_unavailable");
    },
  };
}
