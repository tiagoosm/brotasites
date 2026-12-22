import { describe, expect, it } from "vitest";
import { checkConfig } from "../src/index.js";
import { fixture, fixture13 } from "./helpers.js";

const checks = (input: unknown) => checkConfig(input).findings.map((finding) => finding.check);

describe("checkConfig", () => {
  it("passes the fixture", () => {
    expect(checkConfig(fixture()).findings).toEqual([]);
  });

  it("reports schema problems and low contrast on the client's colors", () => {
    const broken = fixture() as Record<string, unknown>;
    delete broken.business;
    expect(checks(broken)).toContain("schema");
    const colors = fixture();
    colors.design.overrides = { colors: { text: "#EEEEEE" } };
    const result = checkConfig(colors);
    expect(result.findings[0]).toMatchObject({ check: "contrast", fix: { type: "repair-colors" } });
  });

  it("reports an empty about section and text cut at the limit", () => {
    const config = fixture();
    const sobre = config.sections.find((s) => s.id === "sobre");
    if (sobre?.id === "sobre") sobre.content.text = "";
    expect(checks(config)).toEqual(["empty-section"]);
    if (sobre?.id === "sobre") sobre.content.text = "a".repeat(800);
    expect(checks(config)).toEqual(["cut-off-text"]);
  });
});

// E57 PR 1: "cor da marca alterada" holds a site whose palette lost the client's colors.
describe("brand colors", () => {
  it("passes a 1.3 site that keeps the chosen colors", () => {
    expect(checks(fixture13())).not.toContain("brand-color");
  });

  it("holds a site whose primary or accent moved", () => {
    for (const role of ["primary", "accent"] as const) {
      const config = fixture13();
      if (!config.design.identity) throw new Error("fixture");
      config.design.identity.palette[role] = "#7A2E0A";
      const finding = checkConfig(config).findings.find((item) => item.check === "brand-color");
      expect(finding).toMatchObject({
        severity: "high",
        where: "page",
        fix: { type: "repair-colors" },
      });
      expect(finding?.message).toMatch(/^Cor da marca alterada/);
    }
  });

  it("holds a site whose record misses a chosen color", () => {
    const config = fixture13();
    config.brand.brandColors = ["#B45309", "#78350F", "#F2C230"];
    expect(checks(config)).toContain("brand-color");
  });

  // E59 PR 2: the other two directions have their own rule, and breaking it never holds a site.
  it("checks an evolved or contrast site against its own rule only", () => {
    for (const rule of ["evolved", "contrast"] as const) {
      const config = fixture13();
      if (!config.brand.colorUsage || !config.design.identity) throw new Error("fixture");
      config.brand.colorUsage.rule = rule;
      const { palette } = config.design.identity;
      palette.accent = "#1D4ED8";
      palette.primary = rule === "evolved" ? "#8A3B00" : "#B45309";
      expect(checks(config)).not.toContain("brand-color");
      expect(checks(config)).not.toContain("brand-rule");
      palette.primary = "#1D4ED8";
      const finding = checkConfig(config).findings.find((item) => item.check === "brand-rule");
      expect(finding).toMatchObject({ severity: "low", where: "page" });
      expect(checks(config)).not.toContain("brand-color");
    }
  });

  it("leaves a site without the record alone (approved before E57)", () => {
    const config = fixture13();
    config.brand.colorUsage = undefined;
    if (config.design.identity) config.design.identity.palette.primary = "#7A2E0A";
    expect(checks(config)).not.toContain("brand-color");
  });
});
