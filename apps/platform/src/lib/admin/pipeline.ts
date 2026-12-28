import { isClientFix } from "@brotasites/schema/job-error";
import { stuckAfterMinutes, URGENT_FACTOR } from "@/config/admin";

// Sites in production (E52, Sites): the stages a site goes through before it is live, whether it
// is stuck in one (bands from config/admin.ts), and the order the team reads them in.

export const PRODUCTION_STATUSES = [
  "generating_directions",
  "awaiting_direction_choice",
  "generating",
  "building",
  "awaiting_approval",
  "publishing",
] as const;

export type StageBand = "ok" | "attention" | "urgent";

/** Since when the site is in its stage; before the column existed, the last update (an estimate). */
export function stageSince(row: { statusChangedAt: string | null; updatedAt: string }): {
  at: string;
  estimated: boolean;
} {
  return row.statusChangedAt
    ? { at: row.statusChangedAt, estimated: false }
    : { at: row.updatedAt, estimated: true };
}

export function stageBand(status: string, since: string, now = Date.now()): StageBand {
  const limit = stuckAfterMinutes[status];
  if (!limit) return "ok";
  const minutes = (now - Date.parse(since)) / 60_000;
  if (minutes > limit * URGENT_FACTOR) return "urgent";
  if (minutes > limit) return "attention";
  return "ok";
}

export function inStageFor(since: string, now = Date.now()): string {
  const minutes = Math.floor((now - Date.parse(since)) / 60_000);
  if (minutes < 1) return "menos de 1 min";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 dia" : `${days} dias`;
}

/** A failure, or a stage past its limit. */
export function needsTeam(row: {
  status: string;
  band: StageBand;
  statusMessage?: string | null;
}): boolean {
  // E64: what only the client can change is not the team's work.
  if (row.status === "needs_attention" && isClientFix(row.statusMessage)) return false;
  return row.status === "needs_attention" || row.status === "failed" || row.band !== "ok";
}

const bandOrder: Record<StageBand, number> = { urgent: 0, attention: 1, ok: 2 };

export function sortPipeline<T extends { band: StageBand; since: string }>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) => bandOrder[a.band] - bandOrder[b.band] || Date.parse(a.since) - Date.parse(b.since),
  );
}
