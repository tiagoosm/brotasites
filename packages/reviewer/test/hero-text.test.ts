import { heroTextIssues, type SiteConfig13 } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import {
  applyFixes,
  type BrowserResult,
  checkConfig,
  type Finding,
  type ReviewOptions,
  reviewSite,
  SimulatedReviewerAgent,
} from "../src/index.js";
import { cleanFiles, cleanHtml, fakeDist, fixture13 } from "./helpers.js";

// E57 PR 3: on a compact hero (design.heroText "compact") the reviewer measures the hero text
// against the limits and shortens it; the fields the client edited by hand stay as they are.

const longTitle = "Pães de fermentação natural feitos todo dia com muito carinho";
const longSubtitle =
  "Fornadas desde cedo no bairro. Encomendas para festas e cafés da manhã com entrega no mesmo dia para toda a cidade.";

function withHero(compact: boolean, edited: string[] = []): SiteConfig13 {
  const config = fixture13();
  const hero = config.sections.find((section) => section.id === "hero");
  if (hero?.id !== "hero") throw new Error("fixture");
  hero.content.title = longTitle;
  hero.content.subtitle = longSubtitle;
  if (compact) config.design = { ...config.design, heroText: "compact" };
  config.ai = { ...config.ai, userEditedFields: edited };
  return config;
}

const heroOf = (config: { sections: SiteConfig13["sections"] }) => {
  const hero = config.sections.find((section) => section.id === "hero");
  if (hero?.id !== "hero") throw new Error("no hero");
  return hero.content;
};

const options = {} as ReviewOptions;

describe("hero text check", () => {
  it("reports a long compact hero as one repairable finding", () => {
    const findings = checkConfig(withHero(true)).findings.filter(
      (finding) => finding.check === "hero-text",
    );
    expect(findings).toEqual([
      expect.objectContaining({
        check: "hero-text",
        severity: "high",
        where: "hero",
        fix: { type: "hero-text" },
        message: expect.stringContaining(
          "Texto do topo passa do limite (título com mais de 7 palavras",
        ),
      }),
    ]);
  });

  it("still returns a config to build, so the other checks run", () => {
    const checked = checkConfig(withHero(true));
    expect(checked.config).toBeDefined();
    expect(checked.findings.some((finding) => finding.check === "schema")).toBe(false);
  });

  it("leaves a hero without the marker alone", () => {
    const checked = checkConfig(withHero(false));
    expect(checked.findings.filter((finding) => finding.check === "hero-text")).toEqual([]);
  });

  it("shortens the hero when the fix is applied", async () => {
    const config = withHero(true);
    const finding = checkConfig(config).findings.find((item) => item.check === "hero-text");
    const applied = await applyFixes(config, [finding as Finding], options, []);
    expect(applied.fixes).toContain("texto do topo encurtado");
    expect(heroTextIssues(heroOf(applied.config))).toEqual([]);
  });

  it("keeps a title the client edited by hand", async () => {
    const config = withHero(true, ["sections.hero.content.title"]);
    const finding = checkConfig(config).findings.find((item) => item.check === "hero-text");
    const applied = await applyFixes(config, [finding as Finding], options, []);
    const hero = heroOf(applied.config);
    expect(hero.title).toBe(longTitle);
    expect(hero.subtitle?.length).toBeLessThanOrEqual(100);
  });

  it("reports no fix when every long field was edited by hand", async () => {
    const config = withHero(true, [
      "sections.hero.content.title",
      "sections.hero.content.subtitle",
    ]);
    const finding = checkConfig(config).findings.find((item) => item.check === "hero-text");
    const applied = await applyFixes(config, [finding as Finding], options, []);
    expect(applied.fixes).toEqual([]);
    expect(heroOf(applied.config).title).toBe(longTitle);
  });
});

describe("hero text repair in the review loop", () => {
  const review = (config: SiteConfig13) =>
    reviewSite({
      config,
      form: fixture13(),
      build: async () => ({ distDir: fakeDist(cleanHtml, cleanFiles) }),
      agent: new SimulatedReviewerAgent(),
      browser: async (): Promise<BrowserResult> => ({ findings: [], screenshots: [], metrics: [] }),
    });

  it("shortens a long compact hero and the site passes", async () => {
    const report = await review(withHero(true));
    expect(report.rounds[0]?.fixes).toContain("texto do topo encurtado");
    expect(report.status).toBe("passed");
    expect(heroTextIssues(heroOf(report.config))).toEqual([]);
  });

  it("repairs the client's colors in the same round as a long hero", async () => {
    const config = withHero(true);
    config.design.overrides = { colors: { text: "#EEEEEE" } };
    const report = await review(config);
    expect(report.rounds[0]?.fixes).toEqual(
      expect.arrayContaining(["cores ajustadas para contraste AA", "texto do topo encurtado"]),
    );
    expect(report.status).toBe("passed");
  });

  it("shortens a long title when the hero has no subtitle", async () => {
    const config = withHero(true);
    const content = heroOf(config);
    delete content.subtitle;
    const report = await review(config);
    expect(report.rounds[0]?.findings.map((finding) => finding.check)).toContain("hero-text");
    expect(report.status).toBe("passed");
    expect(heroTextIssues(heroOf(report.config))).toEqual([]);
  });
});
