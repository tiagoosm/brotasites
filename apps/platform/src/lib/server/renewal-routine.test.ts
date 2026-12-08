import { describe, expect, it, vi } from "vitest";
import { type RenewalCandidate, runRenewalRoutine } from "./renewal-routine";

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
