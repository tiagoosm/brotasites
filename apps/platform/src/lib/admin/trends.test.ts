import { describe, expect, it } from "vitest";
import {
  buckets,
  countBy,
  parsePeriod,
  profitOf,
  revenueBy,
  reviewHours,
  serviceCostIncrements,
  spDay,
  sumBy,
} from "./trends";

describe("parsePeriod", () => {
  it("accepts the three periods and falls back to the day", () => {
    expect(parsePeriod("semana")).toBe("semana");
    expect(parsePeriod("mes")).toBe("mes");
    expect(parsePeriod("dia")).toBe("dia");
    expect(parsePeriod("ano")).toBe("dia");
    expect(parsePeriod(null)).toBe("dia");
  });
});

describe("spDay", () => {
  it("dates an instant in São Paulo time", () => {
    expect(spDay("2026-12-04T01:00:00Z")).toBe("2026-12-03");
    expect(spDay("2026-12-04T03:00:00Z")).toBe("2026-12-04");
  });
});

describe("buckets", () => {
  it("gives the last 30 days, oldest first", () => {
    const days = buckets("dia", "2026-12-04");
    expect(days).toHaveLength(30);
    expect(days[29]).toEqual({
      key: "2026-12-04",
      label: "04/12",
      first: "2026-12-04",
      last: "2026-12-04",
    });
    expect(days[0]?.first).toBe("2026-11-05");
  });

  it("gives 12 weeks starting on Monday, across the year", () => {
    const weeks = buckets("semana", "2027-01-06");
    expect(weeks).toHaveLength(12);
    expect(weeks[11]).toMatchObject({ first: "2027-01-04", last: "2027-01-10", label: "04/01" });
    expect(weeks[10]).toMatchObject({ first: "2026-12-28", last: "2027-01-03" });
  });

  it("gives 12 months, across the year", () => {
    const months = buckets("mes", "2027-01-15");
    expect(months).toHaveLength(12);
    expect(months[11]).toMatchObject({ first: "2027-01-01", last: "2027-01-31", label: "jan/27" });
    expect(months[10]).toMatchObject({ first: "2026-12-01", last: "2026-12-31", label: "dez/26" });
    expect(months[0]?.first).toBe("2026-02-01");
    expect(months[0]?.last).toBe("2026-02-28");
  });
});

describe("countBy and sumBy", () => {
  const weeks = buckets("semana", "2026-12-04");
  it("counts each day in its bucket and gives a real zero to an empty bucket", () => {
    const counts = countBy(weeks, ["2026-12-01", "2026-12-04", "2026-11-24", "2020-01-01"]);
    expect(counts[11]).toBe(2);
    expect(counts[10]).toBe(1);
    expect(counts[0]).toBe(0);
  });
  it("sums values per bucket", () => {
    const sums = sumBy(weeks, [
      { day: "2026-12-01", value: 1.5 },
      { day: "2026-12-03", value: 2 },
    ]);
    expect(sums[11]).toBe(3.5);
  });
});

describe("serviceCostIncrements", () => {
  it("counts a month-to-date cost once: only the increase since the last snapshot of the month", () => {
    const rows = serviceCostIncrements([
      {
        service: "cloudflare",
        metric: "requests_month",
        period: "month",
        day: "2026-11-29",
        costUsd: 2,
      },
      {
        service: "cloudflare",
        metric: "requests_month",
        period: "month",
        day: "2026-11-30",
        costUsd: 3,
      },
      {
        service: "cloudflare",
        metric: "requests_month",
        period: "month",
        day: "2026-12-01",
        costUsd: 0.5,
      },
      {
        service: "cloudflare",
        metric: "requests_month",
        period: "month",
        day: "2026-12-02",
        costUsd: 1,
      },
    ]);
    expect(rows).toEqual([
      { day: "2026-11-29", value: 2 },
      { day: "2026-11-30", value: 1 },
      { day: "2026-12-01", value: 0.5 },
      { day: "2026-12-02", value: 0.5 },
    ]);
  });

  it("counts a current value that dips and rises again only once within the month", () => {
    const rows = serviceCostIncrements([
      { service: "cloudflare", metric: "r2_storage", period: "now", day: "2026-12-01", costUsd: 2 },
      { service: "cloudflare", metric: "r2_storage", period: "now", day: "2026-12-02", costUsd: 1 },
      { service: "cloudflare", metric: "r2_storage", period: "now", day: "2026-12-03", costUsd: 2 },
    ]);
    expect(rows.map((row) => row.value)).toEqual([2, 0, 0]);
  });

  it("takes a day's cost as it is and never counts a drop as negative", () => {
    const rows = serviceCostIncrements([
      {
        service: "domains",
        metric: "registrations_month",
        period: "month",
        day: "2026-12-02",
        costUsd: 10,
      },
      {
        service: "domains",
        metric: "registrations_month",
        period: "month",
        day: "2026-12-03",
        costUsd: 8,
      },
      { service: "supabase", metric: "egress_day", period: "day", day: "2026-12-03", costUsd: 0.2 },
    ]);
    expect(rows).toContainEqual({ day: "2026-12-03", value: 0 });
    expect(rows).toContainEqual({ day: "2026-12-03", value: 0.2 });
  });
});

describe("revenueBy", () => {
  const days = buckets("dia", "2026-12-04");
  it("is null until real payments exist", () => {
    expect(revenueBy(days, { enabled: false, payments: [], refunds: [] })).toBeNull();
  });
  it("counts paid and refunded live Stripe payments as gross and the refunds apart", () => {
    const answer = revenueBy(days, {
      enabled: true,
      payments: [
        { day: "2026-12-04", cents: 29700 },
        { day: "2026-12-04", cents: 29700 },
      ],
      refunds: [{ day: "2026-12-04", cents: 29700 }],
    });
    expect(answer?.[29]).toEqual({ gross: 29700 * 2, refunds: 29700, net: 29700 });
    expect(answer?.[0]).toEqual({ gross: 0, refunds: 0, net: 0 });
  });
});

describe("profitOf", () => {
  it("does not compute profit without revenue, but shows the cost", () => {
    const answer = profitOf({ netCents: null, costUsd: 2, published: 1, rate: 5 });
    expect(answer).toMatchObject({ costBrl: 10, profitBrl: null, marginPerSiteBrl: null });
  });
  it("subtracts the costs, estimated when converted from dollars", () => {
    const answer = profitOf({ netCents: 29700, costUsd: 2, published: 2, rate: 5 });
    expect(answer).toEqual({
      costBrl: 10,
      profitBrl: 287,
      marginPerSiteBrl: 143.5,
      quality: "estimado",
      loss: false,
    });
  });
  it("says loss when the costs pass the revenue", () => {
    const answer = profitOf({ netCents: 0, costUsd: 3, published: 0, rate: 5 });
    expect(answer).toMatchObject({ profitBrl: -15, loss: true, marginPerSiteBrl: null });
  });
  it("is real when nothing had to be converted", () => {
    expect(profitOf({ netCents: 100, costUsd: 0, published: 1, rate: 5 }).quality).toBe("real");
  });
});

describe("reviewHours", () => {
  it("measures each approval from the last finished build before it", () => {
    const rows = reviewHours(
      [
        { siteId: "a", at: "2026-12-01T10:00:00Z" },
        { siteId: "a", at: "2026-12-02T10:00:00Z" },
        { siteId: "b", at: "2026-12-02T12:00:00Z" },
      ],
      [
        { siteId: "a", at: "2026-12-02T16:00:00Z" },
        { siteId: "c", at: "2026-12-02T16:00:00Z" },
      ],
    );
    expect(rows).toEqual([{ day: "2026-12-02", value: 6 }]);
  });
});

describe("averageBy", () => {
  it("averages each bucket and leaves an empty one without a value", async () => {
    const { averageBy } = await import("./trends");
    const days = buckets("dia", "2026-12-04");
    const answer = averageBy(days, [
      { day: "2026-12-04", value: 2 },
      { day: "2026-12-04", value: 5 },
    ]);
    expect(answer[29]).toBe(3.5);
    expect(answer[0]).toBeNull();
  });
});
