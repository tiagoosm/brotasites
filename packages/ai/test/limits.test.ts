import { describe, expect, it } from "vitest";
import {
  costOf,
  dayOf,
  defaultLimits,
  LimitReached,
  limitsFromEnv,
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
      dailyBudgetUsd: 10,
      alertRatio: 0.8,
      maxCostPerSiteUsd: 2,
    });
    for (const siteId of ["a", "b", "c"]) await guard.admit("copy", { siteId, accountId: "acc" });
    await expect(guard.admit("copy", { siteId: "d", accountId: "acc" })).rejects.toThrow(/conta/);
  });

  it("alerts once past the alert ratio and stops at the daily budget", async () => {
    const alerts: number[] = [];
    let now = new Date("2026-10-27T15:00:00Z");
    const guard = new SpendingGuard(
      new MemoryUsageStore(),
      { ...defaultLimits, roundsPerSitePerDay: 99, roundsPerAccountPerDay: 99, dailyBudgetUsd: 1 },
      (alert) => alerts.push(alert.spentUsd),
      () => now,
    );
    await guard.record(0.5);
    await guard.record(0.35);
    await guard.record(0.1);
    expect(alerts).toEqual([0.85]);
    await guard.record(0.1);
    await expect(guard.admit("copy", caller)).rejects.toThrow(/orçamento/);
    now = new Date("2026-10-28T15:00:00Z");
    await expect(guard.admit("copy", caller)).resolves.toBeUndefined();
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

describe("per-site ceiling (E56)", () => {
  const usage = { inputTokens: 0, outputTokens: 0, cacheWriteTokens: 0, cacheReadTokens: 0 };
  const call = (siteId: string, costUsd: number) => ({
    task: "copy" as const,
    model: "claude-opus-5-5",
    usage,
    costUsd,
    siteId,
    accountId: "acc-1",
  });

  it("refuses a site whose AI cost reached the ceiling, not the others", async () => {
    const store = new MemoryUsageStore();
    const guard = new SpendingGuard(store, { ...defaultLimits, maxCostPerSiteUsd: 2 });
    await guard.record(1.5, call("site-1", 1.5));
    await expect(guard.admit("copy", caller)).resolves.toBeUndefined();
    await guard.logCall(call("site-1", 0.5));
    expect(await store.siteSpend("site-1")).toBeCloseTo(2);
    await expect(guard.admit("copy", caller)).rejects.toThrow(/teto de custo/);
    await expect(
      guard.admit("copy", { siteId: "site-2", accountId: "acc-1" }),
    ).resolves.toBeUndefined();
  });

  it("says, without counting a round, whether a site may still spend (E56 PR 7)", async () => {
    const store = new MemoryUsageStore();
    const guard = new SpendingGuard(store, { ...defaultLimits, maxCostPerSiteUsd: 2 });
    expect(await guard.allows(caller)).toBe(true);
    await guard.logCall(call("site-1", 2));
    expect(await guard.allows(caller)).toBe(false);
    expect(await guard.allows({ siteId: "site-2", accountId: "acc-1" })).toBe(true);
    await guard.record(defaultLimits.dailyBudgetUsd, call("site-3", 0));
    expect(await guard.allows({ siteId: "site-2", accountId: "acc-1" })).toBe(false);
  });

  it("skips the check when the store cannot sum a site", async () => {
    const store = new MemoryUsageStore();
    Object.assign(store, { siteSpend: undefined });
    const guard = new SpendingGuard(store, { ...defaultLimits, maxCostPerSiteUsd: 0 });
    await expect(guard.admit("copy", caller)).resolves.toBeUndefined();
  });

  it("lets the AI work when the site's total cannot be read (no outage from the ceiling)", async () => {
    const store = new MemoryUsageStore();
    Object.assign(store, {
      siteSpend: async () => {
        throw new Error("Could not find the function public.ai_site_spend");
      },
    });
    const warnings: unknown[] = [];
    const guard = new SpendingGuard(
      store,
      { ...defaultLimits, maxCostPerSiteUsd: 0 },
      () => {},
      () => new Date(),
      (error) => warnings.push(error),
    );
    await expect(guard.admit("copy", caller)).resolves.toBeUndefined();
    expect(warnings).toHaveLength(1);
  });

  it("treats a blank AI_MAX_COST_PER_SITE_USD as unset and refuses 0", () => {
    expect(limitsFromEnv({ AI_MAX_COST_PER_SITE_USD: " " }).maxCostPerSiteUsd).toBe(2);
    expect(() => limitsFromEnv({ AI_MAX_COST_PER_SITE_USD: "0" })).toThrow(
      /AI_MAX_COST_PER_SITE_USD/,
    );
  });

  it("reads AI_MAX_COST_PER_SITE_USD, 2 by default", () => {
    expect(limitsFromEnv({}).maxCostPerSiteUsd).toBe(2);
    expect(limitsFromEnv({ AI_MAX_COST_PER_SITE_USD: "1.5" }).maxCostPerSiteUsd).toBe(1.5);
    expect(() => limitsFromEnv({ AI_MAX_COST_PER_SITE_USD: "x" })).toThrow(
      /AI_MAX_COST_PER_SITE_USD/,
    );
  });
});
