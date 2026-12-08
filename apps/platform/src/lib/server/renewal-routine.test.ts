import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { type RenewalCandidate, renewalRoutineDeps, runRenewalRoutine } from "./renewal-routine";

const NOW = new Date("2027-03-01T12:00:00Z");

function candidate(over: Partial<RenewalCandidate> = {}): RenewalCandidate {
  return {
    siteId: "s1",
    subdomain: "padaria-do-ze",
    terms: {
      paidAt: "2026-03-01T12:00:00Z",
      coveredUntil: "2027-03-01T12:00:00Z",
      withdrawn: false,
    },
    ...over,
  };
}

function deps(answers: Record<string, string>, list: RenewalCandidate[]) {
  return {
    candidates: vi.fn(async () => list),
    tick: vi.fn(async (siteId: string) => ({ action: answers[siteId] ?? "none" })),
    setState: vi.fn(async () => "synced" as const),
    log: vi.fn(),
  };
}

describe("runRenewalRoutine", () => {
  it("passes the end of hosting, the grace days and the notice thresholds to the step", async () => {
    const d = deps({}, [candidate()]);
    await runRenewalRoutine(d, NOW);
    expect(d.tick).toHaveBeenCalledWith("s1", "2027-03-01T12:00:00Z", 30, [60, 30, 7], NOW);
  });

  it("syncs the Worker's state with each move", async () => {
    const d = deps({ a: "grace", b: "offline", c: "live", e: "notice" }, [
      candidate({ siteId: "a", subdomain: "a" }),
      candidate({ siteId: "b", subdomain: "b" }),
      candidate({ siteId: "c", subdomain: "c" }),
      candidate({ siteId: "e", subdomain: "e" }),
    ]);
    const result = await runRenewalRoutine(d, NOW);
    expect(d.setState.mock.calls).toEqual([
      ["a", "grace"],
      ["b", "offline"],
      ["c", "active"],
      // A live site is synced too: a Worker left in grace by a lost race is put right.
      ["e", "active"],
    ]);
    expect(result).toMatchObject({ notices: 1, grace: 1, offline: 1, restored: 1, failed: 0 });
  });

  it("skips sites without a paid publishing or with a withdrawal (their own flow handles them)", async () => {
    const d = deps({}, [
      candidate({ siteId: "x", terms: { paidAt: null, coveredUntil: null, withdrawn: false } }),
      candidate({ siteId: "y", terms: { ...candidate().terms, withdrawn: true } }),
    ]);
    const result = await runRenewalRoutine(d, NOW);
    expect(d.tick).not.toHaveBeenCalled();
    expect(result.skipped).toBe(2);
  });

  it("keeps going when one site fails, and counts it", async () => {
    const d = deps({ b: "grace" }, [
      candidate({ siteId: "a" }),
      candidate({ siteId: "b", subdomain: "b" }),
    ]);
    d.tick.mockImplementationOnce(async () => {
      throw new Error("db");
    });
    const result = await runRenewalRoutine(d, NOW);
    expect(result).toMatchObject({ failed: 1, grace: 1 });
    expect(d.setState).toHaveBeenCalledWith("b", "grace");
  });

  it("counts a Worker failure without undoing the database step (the next run syncs again)", async () => {
    const d = deps({ a: "grace" }, [candidate({ siteId: "a", subdomain: "a" })]);
    d.setState.mockRejectedValueOnce(new Error("KV write failed (500)"));
    const result = await runRenewalRoutine(d, NOW);
    expect(result).toMatchObject({ grace: 1, unsynced: 1 });
  });

  it("re-syncs the Worker for a site already in grace or offline (a failed write is retried)", async () => {
    const d = deps({}, [
      candidate({ siteId: "g", subdomain: "g", status: "grace" }),
      candidate({ siteId: "o", subdomain: "o", status: "offline" }),
    ]);
    d.tick.mockImplementation(async (siteId: string) => ({
      action: "none",
      status: siteId === "g" ? "grace" : "offline",
    }));
    await runRenewalRoutine(d, NOW);
    expect(d.setState.mock.calls).toEqual([
      ["g", "grace"],
      ["o", "offline"],
    ]);
  });
});

describe("renewalRoutineDeps.candidates", () => {
  /** A tiny PostgREST stand-in: records each call and answers rows by table. */
  function fakeDb(siteCount: number) {
    const calls: { table: string; inIds?: number; range?: [number, number] }[] = [];
    const sites = Array.from({ length: siteCount }, (_, index) => ({
      id: `site-${String(index).padStart(5, "0")}`,
      subdomain: `s${index}`,
      status: "live",
    }));
    const db = {
      from(table: string) {
        const call: (typeof calls)[number] = { table };
        calls.push(call);
        const query = {
          select: () => query,
          or: () => query,
          eq: () => query,
          order: () => query,
          in(column: string, values: string[]) {
            if (column === "site_id") call.inIds = values.length;
            return query;
          },
          range(from: number, to: number) {
            call.range = [from, to];
            return Promise.resolve({ data: sites.slice(from, to + 1), error: null });
          },
          // biome-ignore lint/suspicious/noThenProperty: PostgREST's builder is awaited as a thenable.
          then(resolve: (value: { data: unknown[]; error: null }) => unknown) {
            return Promise.resolve({ data: [], error: null }).then(resolve);
          },
        };
        return query;
      },
    };
    return { db: db as unknown as SupabaseClient, calls };
  }

  it("pages through every site and reads payments in small chunks", async () => {
    const { db, calls } = fakeDb(1234);
    const list = await renewalRoutineDeps(db).candidates();
    expect(list).toHaveLength(1234);
    const pages = calls.filter((call) => call.table === "sites");
    expect(pages.length).toBe(3);
    const chunks = calls.filter((call) => call.table === "payments").map((call) => call.inIds ?? 0);
    expect(Math.max(...chunks)).toBeLessThanOrEqual(100);
    expect(chunks.reduce((sum, n) => sum + n, 0)).toBe(1234);
  });
});
