import { describe, expect, it } from "vitest";
import { GB, MB, services } from "@/config/services";
import {
  overageUsd,
  seriesFor,
  servicesView,
  tooSoon,
  type UsageSnapshot,
  usageLevel,
} from "./services";

describe("usageLevel", () => {
  it("warns from 80 % and marks the limit from 100 %", () => {
    expect(usageLevel(79, 100)).toBe("ok");
    expect(usageLevel(80, 100)).toBe("alert");
    expect(usageLevel(100, 100)).toBe("over");
    expect(usageLevel(150, 100)).toBe("over");
  });

  it("has no level for a metric without a limit", () => {
    expect(usageLevel(5, null)).toBe("none");
    expect(usageLevel(5, 0)).toBe("none");
  });
});

describe("overageUsd", () => {
  it("costs nothing under the limit", () => {
    expect(overageUsd(400 * MB, 500 * MB, 0.125 / GB)).toBe(0);
  });

  it("charges only what passes the limit", () => {
    expect(overageUsd(600 * MB, 500 * MB, 0.125 / GB)).toBeCloseTo((100 * MB * 0.125) / GB, 8);
  });

  it("is unknown without a limit or a price", () => {
    expect(overageUsd(10, null, 1)).toBeNull();
    expect(overageUsd(10, 5, null)).toBeNull();
  });
});

describe("seriesFor", () => {
  const row = (day: string, value: number): UsageSnapshot => ({
    service: "ai",
    metric: "spend_today",
    day,
    value,
    limit: 20,
    costUsd: value,
    quality: "real",
  });

  it("keeps a gap where a day has no snapshot", () => {
    const series = seriesFor(
      [row("2026-12-01", 1), row("2026-12-03", 3), { ...row("2026-12-02", 9), metric: "other" }],
      "spend_today",
      3,
      "2026-12-03",
    );
    expect(series).toEqual([
      { day: "2026-12-01", value: 1 },
      { day: "2026-12-02", value: null },
      { day: "2026-12-03", value: 3 },
    ]);
  });

  it("crosses a month boundary", () => {
    expect(seriesFor([], "x", 2, "2026-12-01").map((point) => point.day)).toEqual([
      "2026-11-30",
      "2026-12-01",
    ]);
  });
});

describe("services config", () => {
  it("dates every limit or marks it to verify", () => {
    for (const service of services) {
      for (const metric of service.metrics) {
        if (metric.limit === null && !metric.limitFrom) continue;
        expect(service.checkedOn !== null || metric.toVerify === true).toBe(true);
      }
    }
  });

  it("lists every service in a fixed order", () => {
    expect(services.map((service) => service.id)).toEqual([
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

describe("servicesView", () => {
  const snap = (over: Partial<UsageSnapshot>): UsageSnapshot => ({
    service: "supabase",
    metric: "db_bytes",
    day: "2026-12-03",
    value: 450 * MB,
    limit: 500 * MB,
    costUsd: 0,
    quality: "real",
    ...over,
  });

  it("shows the newest value with its level, date and series", () => {
    const view = servicesView({
      rows: [snap({ day: "2026-12-02", value: 100 * MB }), snap({})],
      today: "2026-12-03",
      days: 30,
      aiDailyBudgetUsd: 20,
      notConfigured: [],
    });
    const db = view
      .find((service) => service.id === "supabase")
      ?.metrics.find((m) => m.key === "db_bytes");
    expect(db).toMatchObject({
      value: 450 * MB,
      level: "alert",
      asOf: "2026-12-03",
      missingReason: null,
    });
    expect(db?.series).toHaveLength(30);
    expect(db?.series.at(-2)?.value).toBe(100 * MB);
  });

  it("never reads a metric without rows as 0", () => {
    const view = servicesView({
      rows: [],
      today: "2026-12-03",
      days: 30,
      aiDailyBudgetUsd: 20,
      notConfigured: ["cloudflare_analytics"],
    });
    const cloudflare = view.find((service) => service.id === "cloudflare");
    const requests = cloudflare?.metrics.find((m) => m.key === "workers_requests");
    expect(requests).toMatchObject({ value: null, level: "none", missingReason: "not_configured" });
    expect(cloudflare?.metrics.find((m) => m.key === "kv_operations")?.missingReason).toBe(
      "to_verify",
    );
    expect(cloudflare?.metrics.find((m) => m.key === "saas_hostnames")?.missingReason).toBe(
      "no_data",
    );
  });

  it("names a later refusal and keeps the last good value with its date", () => {
    const view = servicesView({
      rows: [snap({ day: "2026-12-02" })],
      gaps: [{ service: "supabase", metric: "db_bytes", day: "2026-12-03", reason: "unreadable" }],
      today: "2026-12-03",
      days: 30,
      aiDailyBudgetUsd: 20,
      notConfigured: [],
    });
    const db = view[1]?.metrics.find((m) => m.key === "db_bytes");
    expect(db).toMatchObject({
      value: 450 * MB,
      asOf: "2026-12-02",
      missingReason: "unreadable",
      stale: true,
      level: "none",
    });
  });

  it("marks an old value as stale, without a level", () => {
    const view = servicesView({
      rows: [
        snap({ service: "ai", metric: "spend_today", day: "2026-11-28", value: 30, limit: 20 }),
        snap({ service: "ai", metric: "spend_month", day: "2026-11-30", value: 90, limit: null }),
        snap({
          service: "cloudflare",
          metric: "workers_requests",
          day: "2026-11-30",
          value: 95_000,
          limit: 100_000,
        }),
      ],
      gaps: [],
      today: "2026-12-01",
      days: 30,
      aiDailyBudgetUsd: 20,
      notConfigured: [],
    });
    const [ai, , cloudflare] = view;
    expect(ai?.metrics[0]).toMatchObject({ stale: true, level: "none", value: 30 });
    // Last month's total is not this month's spend.
    expect(ai?.metrics[1]).toMatchObject({ stale: true });
    expect(cloudflare?.metrics[0]).toMatchObject({ stale: false, level: "alert" });
  });

  it("takes the AI limit from the budget when no row has one yet", () => {
    const view = servicesView({
      rows: [],
      today: "2026-12-03",
      days: 30,
      aiDailyBudgetUsd: 25,
      notConfigured: [],
    });
    expect(view[0]?.metrics[0]?.limit).toBe(25);
  });
});

describe("tooSoon", () => {
  it("refuses a refresh within 5 minutes of the last collection", () => {
    const now = Date.parse("2026-12-03T12:00:00Z");
    expect(tooSoon("2026-12-03T11:57:00Z", now)).toBe(true);
    expect(tooSoon("2026-12-03T11:54:00Z", now)).toBe(false);
    expect(tooSoon(null, now)).toBe(false);
  });
});
