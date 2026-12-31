import { describe, expect, it } from "vitest";
import {
  costOf,
  dayOf,
  defaultLimits,
  LimitReached,
  MemoryUsageStore,
  SpendingGuard,
} from "../src/index.js";

const caller = { siteId: "site-1", accountId: "acc-1" };

describe("SpendingGuard", () => {
  it("allows 20 rounds per site and task a day, then refuses", async () => {
    const guard = new SpendingGuard(new MemoryUsageStore());
    for (let i = 0; i < 20; i++) await guard.admit("art-director", caller);
    await expect(guard.admit("art-director", caller)).rejects.toThrow(LimitReached);
    await expect(guard.admit("copy", caller)).resolves.toBeUndefined();
  });

  it("counts the account across its sites", async () => {
    const guard = new SpendingGuard(new MemoryUsageStore(), {
      roundsPerSitePerDay: 20,
      roundsPerAccountPerDay: 3,
      maxPerAccountUsd: 10,
    });
    for (const siteId of ["a", "b", "c"]) await guard.admit("copy", { siteId, accountId: "acc" });
    await expect(guard.admit("copy", { siteId: "d", accountId: "acc" })).rejects.toThrow(/conta/);
  });

  it("does not count the rounds of a team account, however many", async () => {
    const store = new MemoryUsageStore();
    store.teamAccounts.add("acc-1");
    const guard = new SpendingGuard(store);
    for (let i = 0; i < 45; i++) await guard.admit("copy", caller);
    // Another account keeps the normal limit.
    const other = { siteId: "site-2", accountId: "acc-2" };
    for (let i = 0; i < 20; i++) await guard.admit("copy", other);
    await expect(guard.admit("copy", other)).rejects.toThrow(LimitReached);
  });

  it("applies the normal limits when the account cannot be read", async () => {
    const store = new MemoryUsageStore();
    store.teamAccounts.add("acc-1");
    store.accountBalance = async () => {
      throw new Error("down");
    };
    const guard = new SpendingGuard(store, defaultLimits, undefined, () => {});
    for (let i = 0; i < 20; i++) await guard.admit("copy", caller);
    await expect(guard.admit("copy", caller)).rejects.toThrow(LimitReached);
  });

  it("uses the day in Brazil", () => {
    expect(dayOf(new Date("2026-10-28T02:00:00Z"))).toBe("2026-10-27");
  });
});

describe("costOf", () => {
  it("prices tokens by model and errs high on unknown models", () => {
    const usage = {
      inputTokens: 1_000_000,
      outputTokens: 100_000,
      cacheWriteTokens: 0,
      cacheReadTokens: 0,
    };
    expect(costOf("claude-opus-5-5", usage)).toBeCloseTo(6);
    expect(costOf("claude-sonnet-5-5", usage)).toBeCloseTo(3);
    expect(costOf("some-new-model", usage)).toBeCloseTo(15);
    expect(costOf("simulated", usage)).toBe(0);
  });
});

describe("the ceiling per account", () => {
  const spend = (guard: SpendingGuard, costUsd: number, who = caller) =>
    guard.record(costUsd, {
      task: "copy" as const,
      model: "claude-opus-5-6",
      usage: { inputTokens: 0, outputTokens: 0, cacheWriteTokens: 0, cacheReadTokens: 0 },
      costUsd,
      ...who,
    });

  it("never holds a team account, and still records what it spends", async () => {
    const store = new MemoryUsageStore();
    store.teamAccounts.add("acc-1");
    const guard = new SpendingGuard(store);
    await spend(guard, 50);
    expect(await guard.balance(caller)).toMatchObject({ open: true, opensAt: null });
    expect(store.calls).toHaveLength(1);
  });

  it("defaults to US$ 10 per account", () => {
    expect(defaultLimits.maxPerAccountUsd).toBe(10);
  });

  it("counts every site of the account, and only that account", async () => {
    const store = new MemoryUsageStore();
    await spend(new SpendingGuard(store), 6, { siteId: "old", accountId: "acc-1" });
    await spend(new SpendingGuard(store), 4);
    const guard = new SpendingGuard(store);
    expect((await guard.balance(caller)).open).toBe(false);
    await expect(guard.admit("copy", caller)).rejects.toThrow(/teto de IA da conta/);
    const other = { siteId: "site-2", accountId: "acc-2" };
    await expect(guard.admit("copy", other)).resolves.toBeUndefined();
  });

  it("never holds a paid site", async () => {
    const store = new MemoryUsageStore();
    store.paidSites.add(caller.siteId);
    await spend(new SpendingGuard(store), 60);
    await expect(new SpendingGuard(store).admit("copy", caller)).resolves.toBeUndefined();
  });

  it("does not stop a job halfway: a site let in stays in until the job is over", async () => {
    const store = new MemoryUsageStore();
    let now = new Date("2026-12-28T12:00:00Z");
    const guard = new SpendingGuard(store, defaultLimits, () => now);
    expect((await guard.balance(caller)).open).toBe(true);
    await spend(guard, 11);
    expect((await guard.balance(caller)).open).toBe(true);
    now = new Date("2026-12-28T13:00:00Z");
    expect((await guard.balance(caller)).open).toBe(false);
  });

  it("does not hold a client when the balance cannot be read", async () => {
    const store = new MemoryUsageStore();
    store.accountBalance = async () => {
      throw new Error("down");
    };
    const errors: unknown[] = [];
    const guard = new SpendingGuard(store, defaultLimits, undefined, (error) => errors.push(error));
    expect((await guard.balance(caller)).open).toBe(true);
    expect(errors).toHaveLength(1);
  });
});
