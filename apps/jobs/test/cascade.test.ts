import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReviewReport } from "@brotasites/reviewer";
import { SAFETY_VARIANTS } from "@brotasites/reviewer";
import { type AnySiteConfig as SiteConfig, siteConfigSchema } from "@brotasites/schema/v1.3";
import { templatesRoot } from "@brotasites/templates";
import { describe, expect, it } from "vitest";
import { runCascade } from "../src/cascade.js";

const fixture = (): SiteConfig =>
  siteConfigSchema.parse(
    JSON.parse(readFileSync(join(templatesRoot, "e2e/fixture-v12/site-config.json"), "utf8")),
  );

type Outcome = Partial<ReviewReport> & { security?: boolean };

function report(config: SiteConfig, outcome: Outcome): ReviewReport {
  const status = outcome.status ?? "passed";
  return {
    status,
    reason: "x",
    config,
    rounds: [],
    findings: outcome.security
      ? [
          {
            check: "external-request",
            severity: "high",
            security: true,
            blocking: true,
            where: "page",
            message: "x",
          },
        ]
      : (outcome.findings ?? []),
    costUsd: 0.1,
    releasable: outcome.releasable ?? status === "needsAttention",
    belowBar: outcome.belowBar ?? false,
    complianceRan: true,
    ...(outcome.agentScore !== undefined ? { agentScore: outcome.agentScore } : {}),
  };
}

/** A review that answers from a script, one outcome per call, recording what it got. */
function scripted(...outcomes: Outcome[]) {
  const calls: { config: SiteConfig; rewrite: boolean }[] = [];
  return {
    calls,
    review: async (config: SiteConfig, options: { rewrite: boolean }) => {
      calls.push({ config, rewrite: options.rewrite });
      return report(config, outcomes[Math.min(calls.length - 1, outcomes.length - 1)] ?? {});
    },
  };
}

const base = () => ({ copyConfig: fixture(), form: fixture(), seed: "site-1|0" });

describe("runCascade", () => {
  it("stops at step 1 when the review passes with the opinion above the bar", async () => {
    const review = scripted({ status: "passed", agentScore: 90 });
    const result = await runCascade({ ...base(), review: review.review });
    expect(result).toMatchObject({ stage: 1, incident: false, sampled: false });
    expect(review.calls).toHaveLength(1);
    expect(review.calls[0]?.rewrite).toBe(true);
  });

  it("goes to another composition when a gate stays, and stops there when it passes", async () => {
    const review = scripted({ status: "needsAttention" }, { status: "passed" });
    const result = await runCascade({ ...base(), review: review.review });
    expect(result).toMatchObject({ stage: 2, incident: false });
    const first = review.calls[0]?.config.design.identity;
    const second = review.calls[1]?.config.design.identity;
    expect(second?.palette).toEqual(first?.palette);
    expect(second?.sectionVariants).not.toEqual(first?.sectionVariants);
  });

  it("falls back to the safety composition: the client's own text and the base variants", async () => {
    const copy = fixture();
    const hero = copy.sections.find((section) => section.id === "hero");
    if (hero?.id === "hero") hero.content.title = "Texto da IA";
    const review = scripted({ status: "needsAttention" }, { status: "needsAttention" }, {});
    const result = await runCascade({ ...base(), copyConfig: copy, review: review.review });
    expect(result).toMatchObject({ stage: 3, incident: false });
    const safe = review.calls[2];
    expect(safe?.rewrite).toBe(false);
    expect(safe?.config.design.identity?.heroVariant).toBe(SAFETY_VARIANTS.hero);
    const safeHero = safe?.config.sections.find((section) => section.id === "hero");
    expect(safeHero?.id === "hero" && safeHero.content.title).toBe(
      fixture().sections.find((section) => section.id === "hero")?.content.title,
    );
  });

  it("opens an incident only after the three steps fail", async () => {
    const review = scripted({ status: "needsAttention" });
    const result = await runCascade({ ...base(), review: review.review });
    expect(result).toMatchObject({ stage: 4, incident: true });
    expect(review.calls).toHaveLength(3);
    expect(result.stages.map((stage) => stage.status)).toEqual([
      "needsAttention",
      "needsAttention",
      "needsAttention",
    ]);
  });

  it("goes straight to the safety composition on a security finding (E64)", async () => {
    const review = scripted(
      { status: "needsAttention", security: true, releasable: false },
      { status: "passed" },
    );
    const result = await runCascade({ ...base(), review: review.review });
    expect(result).toMatchObject({ stage: 3, incident: false, clientFix: [] });
    expect(review.calls.map((call) => call.rewrite)).toEqual([true, false]);
    expect(result.stages[0]).toMatchObject({ stage: 1, checks: ["external-request"] });
  });

  it("stops at once when only the client can solve it, with what to change (E64)", async () => {
    const review = scripted({
      status: "needsAttention",
      releasable: false,
      findings: [
        {
          check: "minor-photo",
          severity: "high",
          security: true,
          blocking: true,
          where: "page",
          message: "x",
          clientFix: "troque a foto.",
        },
      ],
    });
    const result = await runCascade({ ...base(), review: review.review });
    expect(result).toMatchObject({ stage: 4, incident: true, clientFix: ["troque a foto."] });
    expect(review.calls).toHaveLength(1);
  });

  it("tells the client about their own words only after the safety composition keeps them (E64)", async () => {
    const review = scripted({
      status: "needsAttention",
      findings: [
        {
          check: "promise",
          severity: "high",
          blocking: true,
          where: "servicos",
          message: "x",
          fix: { type: "rewrite-copy" },
          clientFix: "troque a promessa.",
        },
      ],
    });
    const result = await runCascade({ ...base(), review: review.review });
    expect(review.calls).toHaveLength(3);
    expect(result.clientFix).toEqual(["troque a promessa."]);
  });

  it("tries another composition once for an opinion below the bar and keeps the better score", async () => {
    const better = scripted(
      { status: "passed", belowBar: true, agentScore: 40 },
      { status: "passed", belowBar: false, agentScore: 80 },
    );
    const won = await runCascade({ ...base(), review: better.review });
    expect(won).toMatchObject({ stage: 2, incident: false, sampled: false });
    expect(won.report.agentScore).toBe(80);

    const worse = scripted(
      { status: "passed", belowBar: true, agentScore: 50 },
      { status: "changesNeeded", belowBar: true, agentScore: 30 },
    );
    const kept = await runCascade({ ...base(), review: worse.review });
    // Opinion alone never holds the site: it goes on, marked for sampling.
    expect(kept).toMatchObject({ stage: 1, incident: false, sampled: true });
    expect(kept.report.agentScore).toBe(50);
    expect(worse.calls).toHaveLength(2);
  });

  it("keeps the first result when the other composition breaks a gate", async () => {
    const review = scripted(
      { status: "passed", belowBar: true, agentScore: 40 },
      { status: "needsAttention" },
    );
    const result = await runCascade({ ...base(), review: review.review });
    expect(result).toMatchObject({ stage: 1, incident: false, sampled: true });
  });

  it("keeps the clean first page when the other composition hits a security finding", async () => {
    const review = scripted(
      { status: "passed", belowBar: true, agentScore: 40 },
      { status: "needsAttention", security: true, releasable: false },
    );
    const result = await runCascade({ ...base(), review: review.review });
    expect(result).toMatchObject({ stage: 1, incident: false, sampled: true });
  });
});
