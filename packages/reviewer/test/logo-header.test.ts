import { logoHeader } from "@brotasites/catalog";
import type { SiteConfig13 } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import {
  type BrowserResult,
  checkConfig,
  reviewSite,
  SimulatedReviewerAgent,
} from "../src/index.js";
import { cleanFiles, cleanHtml, fakeDist, fixture, fixture13 } from "./helpers.js";

// E57 PR 2: "Logo com contraste ruim no cabeçalho" holds a 1.3 site whose stored header
// decision is not the one its logo and final palette give, and the fix re-derives it.

type Facts = NonNullable<SiteConfig13["brand"]["logo"]>["facts"];
type Header = NonNullable<SiteConfig13["brand"]["logo"]>["header"];

const whiteLogo: Facts = {
  background: { kind: "transparent" },
  content: { tone: "light", color: "#FFFFFF" },
  aspect: 2,
  width: 400,
  height: 200,
  shape: "regular",
  lowResolution: false,
};

function withLogo(facts: Facts, tamper?: (header: Record<string, unknown>) => void): SiteConfig13 {
  const config = fixture13();
  const identity = config.design.identity;
  if (!identity) throw new Error("fixture");
  const palette = { ...identity.palette, ...config.design.overrides.colors };
  const header: Record<string, unknown> = { ...logoHeader(facts, palette) };
  tamper?.(header);
  config.brand.logo = { facts, header: header as Header };
  return config;
}

const logoFindings = (input: unknown) =>
  checkConfig(input).findings.filter((finding) => finding.check === "logo-header");

describe("logo-header check", () => {
  it("passes the decision its logo and palette give", () => {
    expect(logoFindings(withLogo(whiteLogo))).toEqual([]);
  });

  it("holds a white logo stored on a white header", () => {
    const config = withLogo(whiteLogo, (header) => {
      header.background = "#FFFFFF";
      header.text = "#111111";
    });
    expect(logoFindings(config)).toEqual([
      {
        check: "logo-header",
        severity: "high",
        where: "page",
        message: "Logo com contraste ruim no cabeçalho.",
        fix: { type: "logo-header" },
      },
    ]);
  });

  it("holds a complex logo stored without a plate", () => {
    const facts: Facts = { ...whiteLogo, background: { kind: "complex", border: "#777777" } };
    const config = withLogo(facts, (header) => {
      header.plate = null;
    });
    expect(logoFindings(config)).toHaveLength(1);
  });

  it("holds a header the color overrides made stale", () => {
    // A white logo sits on the palette's text color; the client then changed that color.
    const config = withLogo(whiteLogo);
    expect(config.brand.logo?.header.background).toBe("#1C1917");
    config.design.overrides = { colors: { text: "#222222" } };
    expect(logoFindings(config)).toHaveLength(1);
  });

  it("leaves a site without the decision alone", () => {
    expect(logoFindings(fixture13())).toEqual([]);
    expect(logoFindings(fixture())).toEqual([]);
  });
});

describe("logo-header fix", () => {
  it("re-derives the header and the site passes in the first stage", async () => {
    const config = withLogo(whiteLogo, (header) => {
      header.background = "#FFFFFF";
      header.text = "#111111";
    });
    const report = await reviewSite({
      config,
      form: fixture13(),
      build: async () => ({ distDir: fakeDist(cleanHtml, cleanFiles) }),
      agent: new SimulatedReviewerAgent(),
      browser: async (): Promise<BrowserResult> => ({ findings: [], screenshots: [], metrics: [] }),
    });
    expect(report.rounds[0]?.fixes).toContain("cabeçalho refeito a partir da logo");
    expect(report.status).toBe("passed");
    expect(logoFindings(report.config)).toEqual([]);
    const fixed = report.config.schemaVersion === "1.3" ? report.config.brand.logo : undefined;
    expect(fixed?.header.background).not.toBe("#FFFFFF");
  });

  it("keeps whether the logo has letters when it re-derives the header", async () => {
    const config = withLogo(whiteLogo, (header) => {
      header.background = "#FFFFFF";
    });
    if (!config.brand.logo) throw new Error("fixture");
    config.brand.logo = { ...config.brand.logo, hasText: false };
    const report = await reviewSite({
      config,
      form: fixture13(),
      build: async () => ({ distDir: fakeDist(cleanHtml, cleanFiles) }),
      agent: new SimulatedReviewerAgent(),
      browser: async (): Promise<BrowserResult> => ({ findings: [], screenshots: [], metrics: [] }),
    });
    const fixed = report.config.schemaVersion === "1.3" ? report.config.brand.logo : undefined;
    expect(fixed?.hasText).toBe(false);
  });
});
