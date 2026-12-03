import { describe, expect, it } from "vitest";
import { GB, MB, services } from "@/config/services";
import { overageUsd, seriesFor, type UsageSnapshot, usageLevel } from "./services";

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
  it("dates every value or marks it to verify", () => {
    for (const service of services) {
      for (const metric of service.metrics) {
        expect(service.checkedOn !== null || metric.toVerify === true).toBe(true);
      }
    }
  });

  it("lists AI, Supabase and Cloudflare in that order", () => {
    expect(services.map((service) => service.id)).toEqual(["ai", "supabase", "cloudflare"]);
  });
});
