import { createHash } from "node:crypto";
import { fontPairs, ornamentSets, variants } from "@brotasites/catalog";
import { type Criteria, FINISH_MIN, POLISH_CHECKS, type PolishCheck } from "@brotasites/reviewer";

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

export type PolishCounts = Partial<Record<PolishCheck, number>>;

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
  /**
   * `problems`: the grave measured problems of the business's directions, as check@where.
   * `polish` (E63): how many of its directions have each small defect (reviewer/polish.ts).
   */
  businesses: {
    slug: string;
    scores: number[];
    mean: number;
    problems?: string[];
    polish?: PolishCounts;
  }[];
  /** Mean of each criterion over every direction. */
  criteria: Criteria;
  /** Distinct counts (structures, heroes, font pairs, ...). */
  variety: Record<string, number>;
  /** Grave problems the measured checks found (overflow, accessibility, broken requests). */
  highFindings: number;
  /** E57 PR 5: the finish rubric (1 to 5) per section variant, the worst width and page. */
  finish?: Record<string, { min: number; mean: number }>;
  /** The keys of `finish` whose lowest score is under FINISH_MIN. */
  finishBelow?: string[];
  /** E63: the sum of every business's `polish`. It only goes down. */
  polish?: PolishCounts;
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

/**
 * What drew a section: on the home, its block layout, else its catalog variant, else its id.
 * A teaser (`teaser:<id>`) and a section of an own page (`page:<id>`) are kept apart, so their
 * scores never count for the home's variant.
 */
export function finishKey(
  identity: {
    sectionVariants?: Partial<Record<string, string>>;
    layouts?: Partial<Record<string, { arrangement: string }>>;
  },
  entry: { section: string; path: string; teaser?: boolean },
): string {
  const { section } = entry;
  if (entry.path !== "/") return `page:${section}`;
  if (entry.teaser) return `teaser:${section}`;
  const layout = identity.layouts?.[section];
  if (layout) return `layout:${section}-${layout.arrangement}`;
  return identity.sectionVariants?.[section] ?? `section:${section}`;
}

export function aggregateFinish(entries: { key: string; score: number }[]): {
  finish: Record<string, { min: number; mean: number }>;
  finishBelow: string[];
} {
  const byKey = new Map<string, number[]>();
  for (const { key, score } of entries) byKey.set(key, [...(byKey.get(key) ?? []), score]);
  const finish: Record<string, { min: number; mean: number }> = {};
  for (const key of [...byKey.keys()].sort()) {
    const scores = byKey.get(key) ?? [];
    const mean = scores.reduce((sum, value) => sum + value, 0) / scores.length;
    finish[key] = { min: Math.min(...scores), mean: Math.round(mean * 10) / 10 };
  }
  const finishBelow = Object.keys(finish).filter((key) => (finish[key]?.min ?? 0) < FINISH_MIN);
  return { finish, finishBelow };
}

/** The directions that have each defect, whatever the page or width. */
export function aggregatePolish(directions: readonly PolishCheck[][]): PolishCounts {
  const polish: PolishCounts = {};
  for (const check of POLISH_CHECKS) {
    const count = directions.filter((checks) => checks.includes(check)).length;
    if (count > 0) polish[check] = count;
  }
  return polish;
}

/** The businesses' counts added up. */
export function sumPolish(businesses: readonly { polish?: PolishCounts }[]): PolishCounts {
  const total: PolishCounts = {};
  for (const check of POLISH_CHECKS) {
    const count = businesses.reduce((sum, item) => sum + (item.polish?.[check] ?? 0), 0);
    if (count > 0) total[check] = count;
  }
  return total;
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
  const knownBelow = new Set(baseline.finishBelow ?? []);
  for (const key of current.finishBelow ?? []) {
    if (!knownBelow.has(key)) failures.push(`Acabamento abaixo de ${FINISH_MIN}: ${key}.`);
  }
  // A baseline from before E63 has no counts: nothing to compare with.
  if (baseline.polish) {
    const slugs = new Set(shared.map((item) => item.slug));
    const polishBefore = sumPolish(baseline.businesses.filter((item) => slugs.has(item.slug)));
    const polishNow = sumPolish(shared);
    for (const check of POLISH_CHECKS) {
      const old = polishBefore[check] ?? 0;
      const now = polishNow[check] ?? 0;
      if (now > old) failures.push(`Detalhe (${check}) subiu de ${old} para ${now} direções.`);
      if (now < old) notes.push(`Detalhe (${check}): ${old} → ${now} direções.`);
    }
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
    ...(report.finish && Object.keys(report.finish).length > 0
      ? [
          "| Section variant | Lowest | Mean |",
          "|---|---|---|",
          ...Object.entries(report.finish).map(
            ([key, value]) => `| ${key} | ${value.min} | ${value.mean} |`,
          ),
          "",
        ]
      : []),
    ...(report.polish && Object.keys(report.polish).length > 0
      ? [
          "| Small defect | Directions |",
          "|---|---|",
          ...Object.entries(report.polish).map(([key, value]) => `| ${key} | ${value} |`),
          "",
        ]
      : []),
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
