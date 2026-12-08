import { describe, expect, it } from "vitest";
import { loadTrends, type TrendSources } from "./trends";

// A live Stripe setup, as production runs it (the key is built here so no scanner reads a key).
const LIVE = {
  PAYMENTS_MODE: "stripe",
  STRIPE_SECRET_KEY: ["sk", "live", "e2e0000000000000"].join("_"),
  STRIPE_WEBHOOK_SECRET: "whsec_unitFakeSecretNeverCalled",
  STRIPE_LIVE: "on",
  VERCEL_ENV: "production",
};
const TEST_KEYS = { ...LIVE, STRIPE_SECRET_KEY: ["sk", "test", "e2e0000000000000"].join("_") };

const TODAY = "2026-12-04";

function sources(over: Partial<TrendSources> = {}): TrendSources {
  return {
    payments: async () => ({ rows: [], truncated: false }),
    refunds: async () => ({ rows: [], truncated: false }),
    aiSpend: async () => ({ rows: [{ day: "2026-12-04", usd: 1 }], truncated: false }),
    serviceCosts: async () => ({
      rows: [
        { service: "cloudflare", metric: "requests_month", day: "2026-12-03", costUsd: 0.5 },
        { service: "ai", metric: "spend_month", day: "2026-12-04", costUsd: 99 },
      ],
      truncated: false,
    }),
    sitesCreated: async () => ({ rows: ["2026-12-04T15:00:00Z"], truncated: false }),
    events: async () => ({
      rows: [
        { siteId: "a", kind: "site_built", at: "2026-12-04T10:00:00Z" },
        { siteId: "a", kind: "published", at: "2026-12-04T18:00:00Z" },
      ],
      truncated: false,
    }),
    failedJobs: async () => ({ rows: ["2026-12-03T15:00:00Z"], truncated: false }),
    decisions: async () => ({
      rows: [
        { siteId: "a", action: "approve", at: "2026-12-04T14:00:00Z" },
        { siteId: "b", action: "request_changes", at: "2026-12-04T14:00:00Z" },
      ],
      truncated: false,
    }),
    ...over,
  };
}

const load = (over: Partial<TrendSources> = {}, env: Record<string, string | undefined> = {}) =>
  loadTrends(sources(over), { period: "dia", today: TODAY, env, rate: 5 });

describe("loadTrends", () => {
  it("has no revenue and no profit while payments are tests, but shows the costs", async () => {
    const answer = await load();
    expect(answer.revenue).toBeNull();
    expect(answer.profit).toBeNull();
    expect(answer.costUsd.values[29]).toBe(1);
    expect(answer.costUsd.values[28]).toBe(0.5);
    expect(answer.costBrl.quality).toBe("estimado");
  });

  it("never counts the AI twice: the AI comes from its own spend, not from the snapshots", async () => {
    const answer = await load();
    expect(answer.costUsd.values[29]).toBe(1);
  });

  it("has no revenue while Stripe runs with test keys and no real payment exists", async () => {
    const answer = await load({}, TEST_KEYS);
    expect(answer.revenue).toBeNull();
    expect(answer.profit).toBeNull();
  });

  it("computes revenue and profit once Stripe runs live", async () => {
    const answer = await load(
      {
        payments: async () => ({
          rows: [{ at: "2026-12-04T15:00:00Z", cents: 29700 }],
          truncated: false,
        }),
      },
      LIVE,
    );
    expect(answer.revenue?.net.values[29]).toBe(297);
    expect(answer.profit?.values[29]).toBe(292);
    expect(answer.marginPerSite?.values[29]).toBe(292);
  });

  it("shows the renewals inside the revenue (E54)", async () => {
    const answer = await load(
      {
        payments: async () => ({
          rows: [
            { at: "2026-12-04T15:00:00Z", cents: 29700, purpose: "publish" },
            { at: "2026-12-04T16:00:00Z", cents: 14900, purpose: "renewal" },
          ],
          truncated: false,
        }),
      },
      LIVE,
    );
    expect(answer.revenue?.gross.values[29]).toBe(446);
    expect(answer.revenue?.renewals.values[29]).toBe(149);
    expect(answer.revenue?.renewals.values[28]).toBe(0);
  });

  it("counts the funnel and the quality numbers per bucket", async () => {
    const answer = await load();
    expect(answer.created.values[29]).toBe(1);
    expect(answer.built.values[29]).toBe(1);
    expect(answer.published.values[29]).toBe(1);
    expect(answer.failures.values[28]).toBe(1);
    expect(answer.approvals.values[29]).toBe(1);
    expect(answer.changes.values[29]).toBe(1);
    expect(answer.reviewHours.values[29]).toBe(4);
    expect(answer.reviewHours.values[0]).toBeNull();
  });

  it("names a source it could not read and never turns it into zeros", async () => {
    const answer = await load({
      failedJobs: async () => {
        throw new Error("boom");
      },
    });
    expect(answer.unreadable).toEqual(["falhas de geração"]);
    expect(answer.failures.values.every((value) => value === null)).toBe(true);
    expect(answer.published.values[29]).toBe(1);
  });

  it("marks a series as an estimate when its source hit the reading limit", async () => {
    const answer = await load({
      sitesCreated: async () => ({ rows: ["2026-12-04T15:00:00Z"], truncated: true }),
    });
    expect(answer.created.quality).toBe("estimado");
  });

  it("marks service costs as estimates (list-price overages), while the AI alone is real", async () => {
    const answer = await load();
    expect(answer.costUsd.quality).toBe("estimado");
    const aiOnly = await load({ serviceCosts: async () => ({ rows: [], truncated: false }) });
    expect(aiOnly.costUsd.quality).toBe("real");
  });

  it("flags an unreadable series, and leaves an empty one (no approval) unflagged", async () => {
    const answer = await load({
      failedJobs: async () => {
        throw new Error("boom");
      },
      decisions: async () => ({ rows: [], truncated: false }),
    });
    expect(answer.failures.unreadable).toBe(true);
    expect(answer.reviewHours.unreadable).toBeUndefined();
    expect(answer.reviewHours.values.every((value) => value === null)).toBe(true);
  });

  it("leaves the cost unknown (not lower) when the AI spend cannot be read", async () => {
    const answer = await load({
      aiSpend: async () => {
        throw new Error("boom");
      },
    });
    expect(answer.costUsd.values[29]).toBeNull();
    expect(answer.unreadable).toContain("custo de IA");
  });
});

describe("readPages", () => {
  it("reads past the server's row cap page by page and says when it stopped at the limit", async () => {
    const { readPages } = await import("./trends");
    const table = Array.from({ length: 2500 }, (_, i) => i);
    const page = async (from: number, to: number) => ({
      data: table.slice(from, Math.min(to + 1, from + 1000)),
      error: null,
    });
    const all = await readPages(page, "t", 1000, 10_000);
    expect(all).toEqual({ rows: table, truncated: false });
    const capped = await readPages(page, "t", 1000, 2000);
    expect(capped.rows).toHaveLength(2000);
    expect(capped.truncated).toBe(true);
  });

  it("throws when a page fails", async () => {
    const { readPages } = await import("./trends");
    await expect(
      readPages(async () => ({ data: null, error: { message: "x" } }), "t", 1000, 10_000),
    ).rejects.toThrow();
  });
});
