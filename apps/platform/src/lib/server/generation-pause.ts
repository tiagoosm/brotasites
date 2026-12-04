import type { SupabaseClient } from "@supabase/supabase-js";

// The team's generation pause (E52 PR 6). The switch lives on team_settings; the database's
// claim_job does not hand out these kinds while it is on, whatever starts the job. Publishing is
// never paused: a client who paid still goes live.

/** The jobs that spend AI, held while the pause is on. */
export const PAUSED_KINDS = ["directions", "build", "generate"] as const;

export interface PauseState {
  paused: boolean;
  since: string | null;
  /** The member who paused (an id; the page shows "você" or "outra pessoa da equipe"). */
  by: string | null;
  reason: string | null;
}

/** The pause as stored, or null when it could not be read (never a guess). */
export async function readPause(db: SupabaseClient): Promise<PauseState | null> {
  const { data, error } = await db
    .from("team_settings")
    .select(
      "generation_paused, generation_paused_at, generation_paused_by, generation_pause_reason",
    )
    .eq("id", true)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as Record<string, unknown>;
  return {
    paused: row.generation_paused === true,
    since: (row.generation_paused_at as string | null) ?? null,
    by: (row.generation_paused_by as string | null) ?? null,
    reason: (row.generation_pause_reason as string | null) ?? null,
  };
}

/**
 * Turns the pause on or off. Only a row in the other state is written, so asking twice changes
 * nothing the second time; answers whether something changed.
 */
export async function setPause(
  db: SupabaseClient,
  change: { paused: boolean; adminId: string; reason?: string },
): Promise<boolean> {
  const values = change.paused
    ? {
        generation_paused: true,
        generation_paused_at: new Date().toISOString(),
        generation_paused_by: change.adminId,
        generation_pause_reason: change.reason ?? null,
        updated_at: new Date().toISOString(),
      }
    : {
        generation_paused: false,
        generation_paused_at: null,
        generation_paused_by: null,
        generation_pause_reason: null,
        updated_at: new Date().toISOString(),
      };
  const { data, error } = await db
    .from("team_settings")
    .update(values)
    .eq("id", true)
    .eq("generation_paused", !change.paused)
    .select("id");
  if (error) throw new Error("pause_not_saved");
  return (data ?? []).length > 0;
}

/** Said to the client when a new round is asked for during a pause. */
export const generationPaused = {
  text: "A criação de direções está pausada por alguns instantes. Suas respostas estão salvas: tente de novo daqui a pouco.",
  code: "generation_paused",
} as const;
