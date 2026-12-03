import { describe, expect, it } from "vitest";
import { domainAlertText } from "./domain-alerts";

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
