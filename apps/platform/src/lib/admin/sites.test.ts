import { describe, expect, it } from "vitest";
import { domainBySite, publishFacts, sumBySite } from "./sites";

describe("publishFacts", () => {
  it("counts each finished publication as a version and keeps the newest as the last deploy", () => {
    const facts = publishFacts([
      { site_id: "a", finished_at: "2026-11-01T10:00:00Z" },
      { site_id: "a", finished_at: "2026-12-01T10:00:00Z" },
      { site_id: "b", finished_at: null },
    ]);
    expect(facts.get("a")).toEqual({ version: 2, lastDeployAt: "2026-12-01T10:00:00Z" });
    expect(facts.get("b")).toEqual({ version: 1, lastDeployAt: null });
    expect(facts.get("c")).toBeUndefined();
  });
});

describe("domainBySite", () => {
  it("prefers the connected domain over an order, and ignores removed ones", () => {
    const domains = domainBySite(
      [
        { site_id: "a", host: "www.padaria.com.br", status: "active" },
        { site_id: "b", host: "www.velho.com.br", status: "removed" },
      ],
      [
        {
          site_id: "a",
          domain: "padaria.com.br",
          state: "active",
          created_at: "2026-11-01T00:00:00Z",
        },
        {
          site_id: "b",
          domain: "novo.com.br",
          state: "dns_pending",
          created_at: "2026-11-01T00:00:00Z",
        },
        {
          site_id: "b",
          domain: "antigo.com.br",
          state: "failed",
          created_at: "2026-10-01T00:00:00Z",
        },
      ],
    );
    expect(domains.get("a")).toEqual({
      host: "www.padaria.com.br",
      state: "active",
      source: "connected",
    });
    expect(domains.get("b")).toEqual({
      host: "novo.com.br",
      state: "dns_pending",
      source: "order",
    });
  });
});

describe("sumBySite", () => {
  it("adds the cost of each site's calls, as numbers", () => {
    const sums = sumBySite([
      { site_id: "a", cost_usd: "0.010000" },
      { site_id: "a", cost_usd: 0.02 },
      { site_id: null, cost_usd: 5 },
    ]);
    expect(sums.get("a")).toBeCloseTo(0.03);
    expect(sums.size).toBe(1);
  });
});
