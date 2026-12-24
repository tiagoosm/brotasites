import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { variants } from "@brotasites/catalog";
import { siteConfigSchema } from "@brotasites/schema/v1.2";
import { pageRules } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import {
  configOf,
  edgeCases,
  engineInputOf,
  evalBusinesses,
  facts,
  niches,
} from "../src/evals/businesses.js";
import { evaluate } from "../src/evals/evaluate.js";
import { compositionSchema, copySchema, SimulatedModelClient } from "../src/index.js";

// The 30-business evaluation in simulated mode, on every CI run. The summary is printed, so a
// change to a prompt, playbook or check shows its effect in the CI log. With a real model:
// `AI_MODE=live ... pnpm --filter @brotasites/ai eval`.

describe("evaluation set", () => {
  it("has 30 valid businesses, 10 per family of this round", () => {
    expect(facts).toHaveLength(30);
    for (const family of ["food", "beauty", "events-creative"]) {
      expect(facts.filter((item) => item.family === family)).toHaveLength(10);
    }
    for (const item of facts) {
      const parsed = siteConfigSchema.safeParse(configOf(item));
      expect(parsed.success, `${item.name}: ${parsed.error?.message}`).toBe(true);
    }
  });

  it("adds one valid niche business per family the set does not cover (E56 PR 7)", () => {
    const covered = new Set(facts.map((item) => item.family));
    expect(niches.map((item) => item.family).sort()).toEqual(
      [
        "automotive",
        "education",
        "health",
        "home-services",
        "pet-agro-institutions",
        "professionals",
        "retail",
      ].filter((family) => !covered.has(family as never)),
    );
    for (const item of niches) {
      const parsed = siteConfigSchema.safeParse(configOf(item));
      expect(parsed.success, `${item.name}: ${parsed.error?.message}`).toBe(true);
    }
  });

  it("evaluates every family, the first ten businesses one per family (E63)", () => {
    expect(evalBusinesses).toHaveLength(facts.length + niches.length);
    expect(new Set(evalBusinesses.map((item) => item.name)).size).toBe(evalBusinesses.length);
    expect(new Set(evalBusinesses.slice(0, 10).map((item) => item.family)).size).toBe(10);
  });

  it("has valid edge cases: many services and almost no text (E63)", () => {
    for (const item of edgeCases) {
      const parsed = siteConfigSchema.safeParse(configOf(item));
      expect(parsed.success, `${item.name}: ${parsed.error?.message}`).toBe(true);
    }
  });

  it("has one case past the services page threshold and one thin case (E63)", () => {
    const [many, thin] = edgeCases;
    expect(many?.services.length).toBeGreaterThanOrEqual(pageRules.servicos.pageAt);
    expect(thin?.photos).toBe("none");
    expect(thin?.services).toHaveLength(1);
  });

  it("builds a structured-output schema for every business", () => {
    for (const item of evalBusinesses) {
      expect(() => zodOutputFormat(compositionSchema(engineInputOf(item), variants))).not.toThrow();
      expect(() =>
        zodOutputFormat(copySchema(siteConfigSchema.parse(configOf(item)))),
      ).not.toThrow();
    }
  });

  it("meets the bar in simulated mode", async () => {
    const report = await evaluate(new SimulatedModelClient());
    console.log("AI evaluation (simulated):", JSON.stringify(report.summary));
    const { summary } = report;
    expect(summary.jsonValidity).toBe(1);
    expect(summary.answersWithInventedFacts).toBe(0);
    expect(summary.answersWithBannedPhrases).toBe(0);
    expect(summary.genericHeroes).toBe(0);
    expect(summary.finalFactIssues).toBe(0);
    expect(summary.aiCopy).toBe(evalBusinesses.length);
    expect(summary.aiDirections).toBeGreaterThanOrEqual(evalBusinesses.length - 3);
    expect(summary.minDirectionDistance).toBeGreaterThanOrEqual(0.45);
    // E41: the editor is off in simulated mode; with the live model it is measured here.
    expect(summary.editorInventedFacts).toBe(0);
    expect(summary.editorApplied).toBe(0);
    // E41: a redo never comes back close to an earlier round.
    expect(summary.meanRedoDistance).toBeGreaterThanOrEqual(0.6);
    expect(summary.minRedoDistance).toBeGreaterThanOrEqual(0.3);
    expect(summary.costUsd).toBe(0);
    // 133 simulated calls: well under a second alone, over the 5 s default on a loaded CI runner.
  }, 30_000);
});
