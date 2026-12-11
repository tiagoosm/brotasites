import { createHash } from "node:crypto";
import { fontPairs, ornamentSets, variants } from "@brotasites/catalog";
import type { Criteria } from "@brotasites/reviewer";

// E56 PR 7, the taste regression (docs/ai-evals/README.md). Every evaluation business and niche
// goes through the directions job in simulated mode; each direction is built, measured in the
// browser and scored by the simulated critic. The report is compared with the committed baseline
// (docs/ai-evals/taste-baseline.json) and CI fails when taste or variety got worse.

/** The overall mean may drop this much (points) before the run fails. */
export const MAX_MEAN_DROP = 2;
/** One business's mean may drop this much. */
export const MAX_BUSINESS_DROP = 8;
/** Each variety count must keep this share of the baseline. */
export const MIN_VARIETY_SHARE = 0.95;

export interface TasteReport {
  versions: {
    artDirector: string;
    criticFirst: string;
    criticFinal: string;
    simulatedCritic: string;
    catalog: string;
  };
  /** Mean of every direction's score. */
  mean: number;
  /** `problems`: the grave measured problems of the business's directions, as check@where. */
  businesses: { slug: string; scores: number[]; mean: number; problems?: string[] }[];
  /** Mean of each criterion over every direction. */
  criteria: Criteria;
  /** Distinct counts (structures, heroes, font pairs, ...). */
  variety: Record<string, number>;
  /** Grave problems the measured checks found (overflow, accessibility, broken requests). */
  highFindings: number;
}

export interface TasteComparison {
  failures: string[];
  notes: string[];
}

/** 16 hex characters naming the catalog: every variant with its version, font pair and set. */
export function catalogFingerprint(): string {
  const parts = [
    ...variants.map((variant) => `v:${variant.id}@${variant.version}`),
    ...fontPairs.map((pair) => `f:${pair.id}`),
    ...ornamentSets.map((set) => `o:${set.id}`),
  ].sort();
  return createHash("sha256").update(parts.join("\n")).digest("hex").slice(0, 16);
}

export function compareTaste(baseline: TasteReport, current: TasteReport): TasteComparison {
  const failures: string[] = [];
  const notes: string[] = [];
  const before = new Map(baseline.businesses.map((item) => [item.slug, item.mean]));
  // The means over the businesses both runs have: a new one never moves the comparison.
  const shared = current.businesses.filter((item) => before.has(item.slug));
  const average = (values: number[]) =>
    values.length === 0
      ? 0
      : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  const oldMean = average(shared.map((item) => before.get(item.slug) ?? 0));
  const newMean = average(shared.map((item) => item.mean));
  if (newMean < oldMean - MAX_MEAN_DROP) {
    failures.push(`Nota média caiu de ${oldMean} para ${newMean}.`);
  }
  for (const item of current.businesses) {
    const old = before.get(item.slug);
    if (old === undefined) {
      notes.push(`${item.slug}: sem linha de base (nota ${item.mean}).`);
    } else if (item.mean < old - MAX_BUSINESS_DROP) {
      failures.push(`${item.slug}: nota caiu de ${old} para ${item.mean}.`);
    }
  }
  for (const [key, old] of Object.entries(baseline.variety)) {
    const now = current.variety[key] ?? 0;
    if (now < old * MIN_VARIETY_SHARE) {
      failures.push(`Variedade (${key}) caiu de ${old} para ${now}.`);
    }
  }
  if (current.highFindings > baseline.highFindings) {
    failures.push(
      `Problemas graves medidos subiram de ${baseline.highFindings} para ${current.highFindings}.`,
    );
  }
  for (const [key, value] of Object.entries(current.versions)) {
    const old = baseline.versions[key as keyof TasteReport["versions"]];
    if (old !== value) notes.push(`Versão ${key}: ${old} → ${value}.`);
  }
  return { failures, notes };
}

export function tasteMarkdown(report: TasteReport, comparison: TasteComparison): string {
  const lines = [
    "# Taste regression",
    "",
    `Art director prompt \`${report.versions.artDirector}\`, critic prompts \`${report.versions.criticFirst}\` and \`${report.versions.criticFinal}\`, simulated critic \`${report.versions.simulatedCritic}\`, catalog \`${report.versions.catalog}\`.`,
    "",
    `Mean score: **${report.mean}**. Grave measured problems: ${report.highFindings}.`,
    "",
    "| Criterion | Mean |",
    "|---|---|",
    ...Object.entries(report.criteria).map(([key, value]) => `| ${key} | ${value} |`),
    "",
    "| Variety | Distinct |",
    "|---|---|",
    ...Object.entries(report.variety).map(([key, value]) => `| ${key} | ${value} |`),
    "",
    "| Business | Scores | Mean | Grave problems |",
    "|---|---|---|---|",
    ...report.businesses.map(
      (item) =>
        `| ${item.slug} | ${item.scores.join(", ")} | ${item.mean} | ${(item.problems ?? []).join(", ")} |`,
    ),
    "",
    comparison.failures.length > 0 ? "## Failures" : "## No regression",
    ...comparison.failures.map((line) => `- ${line}`),
    ...(comparison.notes.length > 0
      ? ["", "## Notes", ...comparison.notes.map((line) => `- ${line}`)]
      : []),
    "",
  ];
  return lines.join("\n");
}
