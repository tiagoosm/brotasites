import { describe, expect, it } from "vitest";
import { canRetryDomain, domainActions, domainAlertText } from "./domain-alerts";

describe("domain alert text", () => {
  it("says a known alert in plain words", () => {
    expect(domainAlertText("verification")).toContain("ICANN");
  });

  it("never shows an unknown code alone", () => {
    expect(domainAlertText("something_new")).toBe(
      "Alerta sem descrição (something_new): veja o pedido em Domínios.",
    );
  });
});

describe("what Hoje offers on a domain alert", () => {
  it("offers a retry only where the order can run again and a retry can help", () => {
    expect(domainActions("registering", "stuck")).toEqual(["domain_retry", "domain_resolve"]);
    expect(domainActions("failed", "failed")).toEqual(["domain_resolve"]);
    expect(domainActions("registering", "price_limit")).toEqual(["domain_resolve"]);
    expect(domainActions("registry_pending", "verification")).toEqual(["domain_resolve"]);
  });

  it("matches the domains page on which states may run again", () => {
    expect(canRetryDomain("active")).toBe(true);
    expect(canRetryDomain("cancelled")).toBe(false);
    expect(canRetryDomain("expired")).toBe(false);
  });
});
