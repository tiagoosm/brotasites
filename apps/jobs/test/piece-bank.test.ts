import { pieceFromAnswer, simulatedPieceAnswer } from "@brotasites/ai";
import { describe, expect, it } from "vitest";
import { supabasePieceBank } from "../src/piece-bank.js";

// E56 PR 6b: the bank of generated pieces in Supabase. A stored piece is checked again when it
// is read, and a row the team retired is never handed out.

const piece = pieceFromAnswer(simulatedPieceAnswer("espiral", "moderno"), "espiral").piece;
if (!piece) throw new Error("the simulated piece must be valid");

function fakeDb(rows: Record<string, unknown>[]) {
  const calls: { op: string; args: unknown[] }[] = [];
  const chain = (result: unknown) => {
    const self: Record<string, unknown> = {};
    for (const op of ["select", "eq", "order", "limit"]) {
      self[op] = (...args: unknown[]) => {
        calls.push({ op, args });
        return self;
      };
    }
    // biome-ignore lint/suspicious/noThenProperty: a thenable like the Supabase query builder.
    self.then = (resolve: (value: unknown) => void) => resolve(result);
    return self;
  };
  const db = {
    from: (table: string) => {
      calls.push({ op: "from", args: [table] });
      return {
        ...chain({ data: rows, error: null }),
        upsert: async (...args: unknown[]) => {
          calls.push({ op: "upsert", args });
          return { data: null, error: null };
        },
      };
    },
  };
  return { db: db as never, calls };
}

describe("supabasePieceBank", () => {
  it("hands out an active piece and skips a stored one that no longer passes the checks", async () => {
    const broken = { ...piece, parts: [{ kind: "fill", d: "M0 0 url(x)" }] };
    const { db, calls } = fakeDb([
      { piece: broken, personality: "moderno", model: "m", prompt_version: "v", site_id: null },
      { piece, personality: "moderno", model: "m", prompt_version: "v", site_id: null },
    ]);
    const found = await supabasePieceBank(db).find("espiral", "moderno");
    expect(found?.piece).toEqual(piece);
    expect(calls).toContainEqual({ op: "eq", args: ["status", "active"] });
    expect(calls).toContainEqual({ op: "eq", args: ["motif", "espiral"] });
  });

  it("reads a retired fingerprint as retired", async () => {
    const { db } = fakeDb([{ status: "retired" }]);
    expect(await supabasePieceBank(db).isRetired(piece.fingerprint)).toBe(true);
    expect(await supabasePieceBank(fakeDb([]).db).isRetired(piece.fingerprint)).toBe(false);
  });

  it("stores a new piece once, without overwriting a retired one, and keeps only a real site id", async () => {
    const { db, calls } = fakeDb([]);
    await supabasePieceBank(db).add({
      piece,
      personality: "moderno",
      model: "simulated",
      promptVersion: "assets-2026-12-10.1",
      siteId: "padaria-do-ze",
    });
    const upsert = calls.find((call) => call.op === "upsert");
    expect(upsert?.args[0]).toMatchObject({
      fingerprint: piece.fingerprint,
      motif: "espiral",
      personality: "moderno",
      site_id: null,
    });
    expect(upsert?.args[1]).toEqual({ onConflict: "fingerprint", ignoreDuplicates: true });
  });
});
