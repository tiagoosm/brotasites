import type { SiteConfig } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import { checkGates, checkGatesHtml } from "../src/gates.js";
import { fixture } from "./helpers.js";

// E56 PR 3: the automatic gates. They run on every site whatever REVIEW_POLICY says.

const withHero = (
  config: SiteConfig,
  subtitle: string,
  family?: SiteConfig["business"]["family"],
  category?: string,
): SiteConfig => ({
  ...config,
  business: {
    ...config.business,
    ...(family ? { family } : {}),
    ...(category ? { category } : {}),
  },
  sections: config.sections.map((section) =>
    section.id === "hero" ? { ...section, content: { ...section.content, subtitle } } : section,
  ) as SiteConfig["sections"],
});
const checks = (config: SiteConfig, form = fixture()) =>
  checkGates(config, form).map((f) => f.check);

describe("automatic gates (E56 PR 3)", () => {
  it("passes the client's own site", () => {
    expect(checkGates(fixture(), fixture())).toEqual([]);
  });

  it("finds a blocked topic the text brought in", () => {
    const found = checkGates(
      withHero(fixture(), "Aposte no bingo da padaria todo sábado."),
      fixture(),
    );
    expect(found[0]).toMatchObject({
      check: "blocked-topic",
      severity: "high",
      fix: { type: "rewrite-copy" },
    });
  });

  it("finds a blocked topic hidden with look-alike letters or invisible characters", () => {
    expect(checks(withHero(fixture(), "Noite de cаssino na padaria."))).toContain("blocked-topic");
    expect(checks(withHero(fixture(), "Noite de c​assino na padaria."))).toContain("blocked-topic");
  });

  it("finds facts and seals the client never gave", () => {
    expect(checks(withHero(fixture(), "Mais de 500 clientes e selo de qualidade."))).toContain(
      "invented-fact",
    );
  });

  it("forbids health promises whoever wrote them", () => {
    const health = (text: string) => {
      const config = withHero(fixture(), text, "health", "fisioterapia");
      return checks(config, config);
    };
    expect(health("Cura da dor nas costas em poucas sessões.")).toContain("promise");
    expect(health("Resultado garantido no seu tratamento.")).toContain("promise");
    expect(health("O melhor atendimento da cidade.")).toContain("promise");
    expect(health("Mais eficaz que a clínica do lado.")).toContain("promise");
    expect(health("Atendimento com hora marcada e calma.")).not.toContain("promise");
  });

  it("forbids a generated before-and-after or a promised result in beauty", () => {
    const beauty = withHero(fixture(), "Veja o antes e depois das clientes.", "beauty", "estetica");
    expect(checks(beauty, { ...beauty, sections: fixture().sections })).toContain("promise");
  });

  it("forbids food claims the client did not make, and keeps the ones they did", () => {
    expect(checks(withHero(fixture(), "Pães sem glúten e veganos."))).toContain("food-claim");
    const own = withHero(fixture(), "Pães sem glúten todo dia.");
    expect(checks(own, own)).not.toContain("food-claim");
    // "Fermentação natural" is how the bread is made, not a claim.
    expect(checks(fixture())).not.toContain("food-claim");
  });

  it("never shows testimonials for psychology", () => {
    const base = fixture();
    const psychology: SiteConfig = {
      ...base,
      business: { ...base.business, category: "psicologia", family: "health" },
    };
    expect(checks(psychology, psychology)).toContain("psychology-testimonials");
  });

  it("asks for the professional registration in the footer when the family requires it", () => {
    const base = fixture();
    const health: SiteConfig = {
      ...base,
      business: {
        ...base.business,
        category: "fisioterapia",
        family: "health",
        registration: { council: "CREFITO-4", number: "123456-F" },
      },
    };
    const footer = (text: string) => `<html><body><footer>${text}</footer></body></html>`;
    expect(checkGatesHtml(footer("Registro profissional: CREFITO-4 123456-F"), health)).toEqual([]);
    expect(checkGatesHtml(footer("Padaria"), health)[0]).toMatchObject({
      check: "registration-footer",
      severity: "high",
    });
    expect(checkGatesHtml(footer("Padaria"), base)).toEqual([]);
  });
});
