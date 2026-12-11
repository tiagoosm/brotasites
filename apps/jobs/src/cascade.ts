import { variants as catalogVariants, type Variant } from "@brotasites/catalog";
import { type ReviewReport, recompose, safetyComposition } from "@brotasites/reviewer";
import type { AnySiteConfig } from "@brotasites/schema/v1.3";

// E56 PR 3, the cascade (docs/ai-and-reviewer.md, "Review policy"). When a gate or a measured
// check fails, the site is not handed to a person at once:
//   1. the review loop repairs what it can (targeted text rewrite, variant swaps, colors);
//   2. another composition: every section gets another allowed variant, the identity locked;
//   3. the safety composition: the client's own text (no AI copy) on the base variants;
//   4. only then an incident (needs_attention, "Hoje", the alert email).
// A security finding, or an invalid config, skips straight to the incident. The agent's opinion
// below the bar triggers step 2 once and the better score is kept; it never opens an incident.

export type CascadeStage = 1 | 2 | 3 | 4;

export interface CascadeOptions {
  /** The site after the AI copy step. */
  copyConfig: AnySiteConfig;
  /** The client's own answers with the locked identity: the safety composition's text. */
  form: AnySiteConfig;
  /** Base of the new seeds (the site and its round): the same input gives the same page. */
  seed: string;
  /** One review loop; `rewrite` false means no AI rewrite (the safety composition). */
  review: (config: AnySiteConfig, options: { rewrite: boolean }) => Promise<ReviewReport>;
  variants?: readonly Variant[];
  log?: (message: string) => void;
}

export interface CascadeResult {
  /** The report the site goes on with (or the last one, on an incident). */
  report: ReviewReport;
  /** The step that gave the result; 4 is the incident. */
  stage: CascadeStage;
  incident: boolean;
  /** Released with the agent's opinion below the bar: listed for sampling in the panel. */
  sampled: boolean;
  /** Every review that ran, for the stored report. */
  stages: { stage: CascadeStage; status: ReviewReport["status"]; agentScore?: number }[];
  costUsd: number;
}

const held = (report: ReviewReport) => report.status === "needsAttention";
/** Security or an invalid config: no other composition can fix it. */
const terminal = (report: ReviewReport) =>
  held(report) && (!report.releasable || report.findings.some((finding) => finding.security));

export async function runCascade(options: CascadeOptions): Promise<CascadeResult> {
  const variants = options.variants ?? catalogVariants;
  const stages: CascadeResult["stages"] = [];
  let costUsd = 0;
  const run = async (stage: CascadeStage, config: AnySiteConfig, rewrite: boolean) => {
    const report = await options.review(config, { rewrite });
    costUsd += report.costUsd;
    stages.push({
      stage,
      status: report.status,
      ...(report.agentScore !== undefined ? { agentScore: report.agentScore } : {}),
    });
    options.log?.(`cascade step ${stage}: ${report.status}`);
    return report;
  };
  const done = (report: ReviewReport, stage: CascadeStage): CascadeResult => ({
    report,
    stage,
    incident: stage === 4,
    sampled: stage !== 4 && report.belowBar,
    stages,
    costUsd,
  });

  const first = await run(1, options.copyConfig, true);
  if (terminal(first)) return done(first, 4);
  if (!held(first) && !first.belowBar) return done(first, 1);

  const second = await run(2, recompose(first.config, `${options.seed}|2`, variants), true);
  if (!held(first)) {
    // Opinion only: keep the better-scored page that no gate held. The clean first page is never
    // lost to a problem the second composition brought (opinion never holds a site).
    const better =
      !held(second) && (second.agentScore ?? 0) > (first.agentScore ?? 0) ? second : first;
    return done(better, better === second ? 2 : 1);
  }
  if (terminal(second)) return done(second, 4);
  if (!held(second)) return done(second, 2);

  const third = await run(3, safetyComposition(options.form), false);
  if (!held(third)) return done(third, 3);
  return done(third, 4);
}
