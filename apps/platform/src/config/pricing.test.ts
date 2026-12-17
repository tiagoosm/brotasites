import { describe, expect, it } from "vitest";
import {
  adjustmentsDaysOf,
  featuresOf,
  formatBRL,
  isPlanId,
  planAmountCents,
  planIds,
  planPrice,
  planPriceList,
  pricing,
  testPriceActive,
} from "./pricing";

describe("pricing", () => {
  it("formats prices in reais", () => {
    expect(formatBRL(297).replace(/\s/g, " ")).toBe("R$ 297");
  });

  it("has the three plans, each complete, with positive prices (E50)", () => {
    expect(Object.keys(pricing.plans)).toEqual(["essencial", "completo", "premium"]);
    for (const id of planIds) {
      const plan = pricing.plans[id];
      expect(plan.name.length).toBeGreaterThan(0);
      expect(plan.tagline.length).toBeGreaterThan(0);
      expect(plan.price).toBeGreaterThan(0);
      expect(plan.renewalPerYear).toBeGreaterThan(0);
      expect(plan.hostingMonths).toBeGreaterThan(0);
      expect(adjustmentsDaysOf(id)).toBeGreaterThan(0);
      expect(plan.support.length).toBeGreaterThan(0);
    }
  });

  it("highlights only the Completo plan, which is the default", () => {
    expect(planIds.filter((id) => pricing.plans[id].popular)).toEqual(["completo"]);
    expect(pricing.defaultPlan).toBe("completo");
  });

  it("charges the test price while it is set, never the launch price (E58)", () => {
    expect(planIds.map((id) => pricing.plans[id].launchPrice)).toEqual([null, null, null]);
    expect(planIds.map((id) => pricing.plans[id].testPrice)).toEqual([1, 1, 1]);
    expect(testPriceActive()).toBe(true);
    expect(planIds.map(planPrice)).toEqual([1, 1, 1]);
    expect(planIds.map(planAmountCents)).toEqual([100, 100, 100]);
    expect(formatBRL(1).replace(/\s/g, " ")).toBe("R$ 1");
  });

  it("keeps the normal prices and renewals everywhere public while a test price is set", () => {
    expect(planIds.map((id) => pricing.plans[id].price)).toEqual([197, 297, 497]);
    expect(planIds.map((id) => pricing.plans[id].renewalPerYear)).toEqual([79, 149, 249]);
    expect(planPriceList().replace(/\s/g, " ")).toBe(
      "Essencial R$ 197, Completo R$ 297 ou Premium R$ 497",
    );
  });

  it("accepts only the known plans", () => {
    expect(isPlanId("completo")).toBe(true);
    for (const value of ["Completo", "gratis", "", null, undefined, 297, "__proto__"]) {
      expect(isPlanId(value)).toBe(false);
    }
  });

  it("lists the same lines in the same order for every plan, so they compare", () => {
    const keys = planIds.map((id) => featuresOf(id, "brotasites.com").map((item) => item.key));
    expect(new Set(keys.map((list) => list.join())).size).toBe(1);
    const essencial = featuresOf("essencial", "brotasites.com");
    expect(essencial.find((item) => item.key === "download")).toEqual({
      key: "download",
      text: "Sem cópia para baixar",
      included: false,
    });
    expect(essencial[0]?.text).toBe("Endereço seunegocio.brotasites.com");
  });

  it("promises only what exists: connecting a domain, and no per-month limit", () => {
    expect(featuresOf("completo", "x")[0]?.text).toBe(
      "Use o seu próprio domínio (conexão incluída)",
    );
    // E51: once BrotaSites registers domains (computed at runtime), the line says so.
    expect(featuresOf("completo", "x", true)[0]?.text).toBe("Domínio próprio incluído (.com)");
    expect(featuresOf("essencial", "x", true)[0]?.text).toBe("Endereço seunegocio.x");
    expect(pricing.adjustmentsPerMonthEnforced).toBe(false);
    const premium = featuresOf("premium", "x")
      .map((item) => item.text)
      .join(" ");
    expect(premium).toContain("Ajustes pelo painel por 12 meses");
    expect(premium).not.toContain("por mês");
  });

  it("keeps the legal texts marked until they are reviewed", () => {
    expect(pricing.legalReviewed).toBe(false);
    expect(pricing.guaranteeDays).toBe(7);
  });
});
