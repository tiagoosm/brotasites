import { describe, expect, it, vi } from "vitest";
import { withRoutineLock } from "./routine-lock";

function deps(took = true) {
  return {
    start: vi.fn(async () => took),
    finish: vi.fn(async () => {}),
  };
}

describe("withRoutineLock", () => {
  it("runs under the lock and records a good run", async () => {
    const d = deps();
    const answer = await withRoutineLock(d, "domain_orders", 10, async () => ({ moved: 3 }));
    expect(answer).toEqual({ ran: true, result: { moved: 3 } });
    expect(d.start).toHaveBeenCalledWith("domain_orders", 10);
    expect(d.finish).toHaveBeenCalledWith("domain_orders", true, null);
  });

  it("skips while another run holds the lock", async () => {
    const d = deps(false);
    const run = vi.fn();
    expect(await withRoutineLock(d, "domain_orders", 10, run)).toEqual({ ran: false });
    expect(run).not.toHaveBeenCalled();
    expect(d.finish).not.toHaveBeenCalled();
  });

  it("releases the lock with a fixed code when the run fails, and fails too", async () => {
    const d = deps();
    await expect(
      withRoutineLock(d, "domain_orders", 10, async () => {
        throw new Error("relation domain_orders secret detail");
      }),
    ).rejects.toThrow("routine_failed");
    expect(d.finish).toHaveBeenCalledWith("domain_orders", false, "routine_failed");
  });
});
