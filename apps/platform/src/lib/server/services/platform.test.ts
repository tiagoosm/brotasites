import { describe, expect, it, vi } from "vitest";
import type { UsageSnapshot } from "@/lib/admin/services";
import {
  domainsCollector,
  jobsCollector,
  paymentsCollector,
  resendCollector,
  vercelCollector,
} from "./platform";
import { collectorsFromEnv, saoPauloRange } from "./run";
import type { UsageReaders } from "./types";

// A live Stripe setup, as production runs it (the key is built here so no scanner reads a key).
const LIVE = {
  PAYMENTS_MODE: "stripe",
  STRIPE_SECRET_KEY: ["sk", "live", "e2e0000000000000"].join("_"),
  STRIPE_WEBHOOK_SECRET: "whsec_unitFakeSecretNeverCalled",
  STRIPE_LIVE: "on",
  VERCEL_ENV: "production",
};
const TEST_KEYS = { ...LIVE, STRIPE_SECRET_KEY: ["sk", "test", "e2e0000000000000"].join("_") };


const DAY = "2026-12-04";

function readers(overrides: Partial<UsageReaders> = {}): UsageReaders {
  return {
    aiSpend: async () => [],
    supabaseUsage: async () => ({ dbBytes: 1, storageBytes: 1, mau: 1 }),
    customHostnames: async () => 0,
    jobsOnDay: async () => ({ runs: 7, failures: 2 }),
    alertEmailsOnDay: async () => 3,
    domainUsage: async () => ({ active: 4, monthUsd: 21.5, unpriced: 0, alerts: 1 }),
    stripeLivePaidInMonth: async () => 5,
    save: vi.fn(async () => {}),
    ...overrides,
  };
}

const byMetric = (rows: UsageSnapshot[]) => (metric: string) => {
  const found = rows.find((row) => row.metric === metric);
  if (!found) throw new Error(`no ${metric}`);
  return found;
};

describe("platform collectors (E52 PR 4)", () => {
  it("files the day's jobs and failures from the platform's own table", async () => {
    const result = await jobsCollector(readers()).collect(DAY);
    const rows = byMetric(result.snapshots.filter((row) => row.day === DAY));
    expect(rows("job_runs")).toMatchObject({
      service: "trigger",
      day: DAY,
      value: 7,
      quality: "real",
    });
    expect(rows("job_failures").value).toBe(2);
    expect(result.missing).toEqual([]);
  });

  it("files the team's alert emails and leaves the account's sends to verify", async () => {
    const result = await resendCollector(readers()).collect(DAY);
    expect(
      byMetric(result.snapshots.filter((row) => row.day === DAY))("alert_emails_day"),
    ).toMatchObject({
      value: 3,
      limit: 100,
      quality: "real",
    });
    expect(result.missing).toEqual([
      { metric: "emails_day", reason: "to_verify" },
      { metric: "emails_month", reason: "to_verify" },
    ]);
  });

  it("reads nothing from Vercel and says so", async () => {
    const result = await vercelCollector().collect(DAY);
    expect(result.snapshots).toEqual([]);
    expect(result.missing.map((item) => item.reason)).toEqual(["to_verify", "to_verify"]);
  });

  it("files the domains, with the month's registrations as their cost", async () => {
    const result = await domainsCollector(readers()).collect(DAY);
    const rows = byMetric(result.snapshots.filter((row) => row.day === DAY));
    expect(rows("registrations_month")).toMatchObject({ value: 21.5, costUsd: 21.5 });
    expect(rows("managed_active").value).toBe(4);
    expect(rows("alerts_open").value).toBe(1);
  });

  it("never shows payments until Stripe runs live: off, stub and test keys included", async () => {
    const stripeLivePaidInMonth = vi.fn(async () => 9);
    for (const env of [{}, { PAYMENTS_MODE: "stub" }, TEST_KEYS, { ...LIVE, STRIPE_LIVE: "" }]) {
      const result = await paymentsCollector(readers({ stripeLivePaidInMonth }), env).collect(DAY);
      expect(result.snapshots).toEqual([]);
      expect(result.missing).toEqual([{ metric: "payments_received", reason: "not_configured" }]);
    }
    expect(stripeLivePaidInMonth).not.toHaveBeenCalled();
  });

  it("counts the month's real Stripe payments once Stripe runs live", async () => {
    const result = await paymentsCollector(readers(), LIVE).collect(DAY);
    expect(
      byMetric(result.snapshots.filter((row) => row.day === DAY))("payments_received"),
    ).toMatchObject({
      service: "stripe",
      value: 5,
      quality: "real",
    });
  });

  it("files yesterday again with its final total, read for that day", async () => {
    const jobsOnDay = vi.fn(async (day: string) =>
      day === "2026-12-03" ? { runs: 40, failures: 9 } : { runs: 1, failures: 0 },
    );
    const result = await jobsCollector(readers({ jobsOnDay })).collect(DAY);
    expect(result.snapshots.map((row) => `${row.metric} ${row.day} ${row.value}`)).toEqual([
      "job_runs 2026-12-03 40",
      "job_failures 2026-12-03 9",
      "job_runs 2026-12-04 1",
      "job_failures 2026-12-04 0",
    ]);
    const emails = await resendCollector(readers()).collect("2026-12-01");
    expect(emails.snapshots.map((row) => row.day)).toEqual(["2026-11-30", "2026-12-01"]);
  });

  it("calls the month's domain spend an estimate when an order has no price", async () => {
    const result = await domainsCollector(
      readers({ domainUsage: async () => ({ active: 1, monthUsd: 10, unpriced: 1, alerts: 0 }) }),
    ).collect(DAY);
    expect(
      result.snapshots
        .filter((row) => row.metric === "registrations_month")
        .map((row) => row.quality),
    ).toEqual(["estimado", "estimado"]);
  });

  it("runs every service's collector", () => {
    expect(collectorsFromEnv(readers(), {}, vi.fn()).map((collector) => collector.id)).toEqual([
      "ai",
      "supabase",
      "cloudflare",
      "trigger",
      "resend",
      "vercel",
      "domains",
      "stripe",
    ]);
  });
});

describe("saoPauloRange", () => {
  it("covers whole São Paulo days (UTC-3)", () => {
    expect(saoPauloRange("2026-12-01", "2026-12-04")).toEqual([
      "2026-12-01T03:00:00.000Z",
      "2026-12-05T03:00:00.000Z",
    ]);
  });
});
