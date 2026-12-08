import { describe, expect, it } from "vitest";
import {
  clientStep,
  confirmedWait,
  orderManagedDomain,
  orderRefusal,
  orderRefusals,
} from "./domain-order-client";
import { OrderRefused } from "./domain-orders";

// E51 part 3: the client follows four steps in plain words, and every refusal has its own.

describe("clientStep", () => {
  it("folds the order's states into four steps and a failure", () => {
    expect(clientStep("requested")).toBe("confirmed");
    expect(clientStep("registering")).toBe("registering");
    expect(clientStep("registry_pending")).toBe("registering");
    expect(clientStep("registered")).toBe("preparing");
    expect(clientStep("dns_pending")).toBe("preparing");
    expect(clientStep("activating")).toBe("preparing");
    expect(clientStep("active")).toBe("active");
    expect(clientStep("failed")).toBe("failed");
    expect(clientStep("cancelled")).toBe("failed");
  });
});

describe("refusals", () => {
  it("every one is in Portuguese, without a registrar's words", () => {
    for (const [status, text] of Object.values(orderRefusals)) {
      expect(status).toBeGreaterThanOrEqual(400);
      expect(text).not.toMatch(/opensrs|cloudflare|\berror\b|http/i);
    }
    expect(orderRefusal(new OrderRefused("name_mismatch"))?.[1]).toContain("letra por letra");
    expect(orderRefusal(new Error("x"))).toBeNull();
  });

  it("no order while BrotaSites does not register domains", async () => {
    const db = {} as Parameters<typeof orderManagedDomain>[0];
    await expect(
      orderManagedDomain(
        db,
        { siteId: "s", userId: "u", domain: "a.com.br", confirmedName: "a.com.br", confirm: true },
        {},
      ),
    ).rejects.toMatchObject({ code: "registrar_unavailable" });
  });
});

// E54 PR 4: at launch the domain is registered only after the 7-day guarantee; the client is told
// so, with the date once the routine has set it.
describe("confirmedWait", () => {
  const now = new Date("2026-12-03T12:00:00Z");

  it("says nothing when the domain is registered at the payment", () => {
    expect(confirmedWait("requested", "payment", "2026-12-08T12:00:00Z", now)).toBeNull();
  });

  it("gives the date the registration starts, after the guarantee", () => {
    expect(confirmedWait("requested", "afterGuarantee", "2026-12-08T12:00:00Z", now)).toBe(
      "2026-12-08T12:00:00Z",
    );
  });

  it("stops waiting once the date passed or the registration started", () => {
    expect(confirmedWait("requested", "afterGuarantee", "2026-12-01T12:00:00Z", now)).toBeNull();
    expect(confirmedWait("registering", "afterGuarantee", "2026-12-08T12:00:00Z", now)).toBeNull();
  });
});
