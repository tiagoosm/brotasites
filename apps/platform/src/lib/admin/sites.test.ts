import { describe, expect, it } from "vitest";
import { domainBySite } from "./sites";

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
