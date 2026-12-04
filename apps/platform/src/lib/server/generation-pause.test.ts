import { describe, expect, it } from "vitest";
import { PAUSED_KINDS, readPause, setPause } from "./generation-pause";

// A tiny stand-in for the Supabase query builder: records the calls and answers what is given.
function fakeDb(answers: { select?: unknown; selectError?: boolean; update?: unknown[] }) {
  const calls: { op: string; args: unknown[] }[] = [];
  const builder = (op: string): Record<string, unknown> => {
    const chain: Record<string, unknown> = {};
    let updating = false;
    for (const name of ["eq", "neq", "in", "order", "limit"]) {
      chain[name] = (...args: unknown[]) => {
        calls.push({ op: `${op}.${name}`, args });
        return chain;
      };
    }
    chain.update = (...args: unknown[]) => {
      calls.push({ op: `${op}.update`, args });
      updating = true;
      return chain;
    };
    // After an update, select() ends the query; otherwise it continues it.
    chain.select = (...args: unknown[]) => {
      calls.push({ op: `${op}.select`, args });
      return updating ? Promise.resolve({ data: answers.update ?? [], error: null }) : chain;
    };
    chain.maybeSingle = async () =>
      answers.selectError
        ? { data: null, error: { message: "x" } }
        : { data: answers.select ?? null, error: null };
    return chain;
  };
  return { calls, db: { from: (table: string) => builder(table) } };
}

describe("generation pause", () => {
  it("pauses only the jobs that spend AI; publishing keeps running", () => {
    expect([...PAUSED_KINDS].sort()).toEqual(["build", "directions", "generate"]);
  });

  it("reads the pause with who, when and why", async () => {
    const { db } = fakeDb({
      select: {
        generation_paused: true,
        generation_paused_at: "2026-12-04T10:00:00Z",
        generation_paused_by: "u1",
        generation_pause_reason: "Gasto de IA alto",
      },
    });
    expect(await readPause(db as never)).toEqual({
      paused: true,
      since: "2026-12-04T10:00:00Z",
      by: "u1",
      reason: "Gasto de IA alto",
    });
  });

  it("answers null (could not read) instead of guessing", async () => {
    const { db } = fakeDb({ selectError: true });
    expect(await readPause(db as never)).toBeNull();
  });

  it("changes nothing when the pause is already in the asked state", async () => {
    const { db } = fakeDb({ update: [] });
    expect(await setPause(db as never, { paused: true, adminId: "u1", reason: "x x x" })).toBe(
      false,
    );
  });

  it("says it changed when a row was updated", async () => {
    const { db, calls } = fakeDb({ update: [{ id: true }] });
    expect(await setPause(db as never, { paused: false, adminId: "u1" })).toBe(true);
    const update = calls.find((call) => call.op === "team_settings.update");
    expect(update?.args[0]).toMatchObject({
      generation_paused: false,
      generation_paused_at: null,
      generation_paused_by: null,
      generation_pause_reason: null,
    });
    // Only when the switch is in the other state: pausing twice writes once.
    expect(calls).toContainEqual({ op: "team_settings.eq", args: ["generation_paused", true] });
  });
});
