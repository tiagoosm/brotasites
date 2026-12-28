import { type QualityCriterion, qualityCriteria } from "./quality-criteria";

// E56 PR 8, "IA e gosto" (docs/ai-and-reviewer.md, "Team panel"): what the team reads about the
// visual critic, the review's incidents, the variety of what clients are shown, the weights the
// catalog learned and the evaluator's runs. Only numbers, check names, subdomains and dates
// leave here: a report's config, the findings' messages and the prompts never do.

export { criterionLabels, type QualityCriterion, qualityCriteria } from "./quality-criteria";

export interface QualityInput {
  reports: {
    siteId: string;
    subdomain: string | null;
    createdAt: string;
    status: string;
    report: Record<string, unknown>;
  }[];
  directions: {
    siteId: string;
    direction: string;
    identity: unknown;
  }[];
  learned: {
    kind: string;
    ref: string;
    weight: number | string;
    suggested: number;
    chosen: number;
    redone: number;
    approved: number;
    updated_at: string;
  }[];
  evalRuns: {
    created_at: string;
    spent_usd: number | string;
    stopped: boolean;
    report: Record<string, unknown>;
  }[];
  /** A read hit its row cap: the numbers cover the most recent rows only. */
  capped: boolean;
}

export interface LearnedRowView {
  ref: string;
  weight: number;
  suggested: number;
  chosen: number;
  redone: number;
  approved: number;
}

export interface AiQuality {
  reviews: number;
  scored: number;
  criteria: Record<QualityCriterion, number> | null;
  meanScore: number | null;
  belowBar: number;
  escalated: number;
  weekly: { key: string; label: string; value: number | null }[];
  lowest: { siteId: string; subdomain: string | null; score: number; createdAt: string }[];
  /**
   * E64: how far each site's last review went before it was solved, and the checks that sent it
   * past each step. "client" stopped on the client's own answers; 4 is the team's incident.
   */
  steps: {
    step: "1" | "2" | "3" | "client" | "4";
    sites: number;
    checks: { check: string; count: number }[];
  }[];
  incidents: {
    byCheck: { check: string; count: number }[];
    latest: { siteId: string; subdomain: string | null; createdAt: string; check: string }[];
    /** E57: sites held by the brand color or the logo-on-header check (any blocking finding). */
    brand: { brandColor: number; logoHeader: number };
    /** E58: sites held by the name-hero, the text-on-photo or the footer font check. */
    look: { heroExtraText: number; heroScrimContrast: number; footerFont: number };
  };
  variety: {
    directions: number;
    heroes: number;
    compositions: number;
    fontPairs: number;
    palettes: number;
    structures: number;
    arrangements: number;
    pieces: number;
  };
  /** rows: every learned variant, including those left at weight 1. */
  learned: { rows: number; up: LearnedRowView[]; down: LearnedRowView[]; updatedAt: string | null };
  evalRuns: {
    createdAt: string;
    spentUsd: number;
    capUsd: number | null;
    stopped: boolean;
    recommendation: Record<string, string>;
  }[];
  capped: boolean;
}

const LIST = 10;
const mean = (values: number[]) =>
  values.length === 0 ? null : Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const finite = (value: unknown): number | null => {
  const number = typeof value === "string" ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) ? number : null;
};

function criteriaOf(report: Record<string, unknown>): Record<QualityCriterion, number> | null {
  const raw = report.criteria;
  if (!isRecord(raw)) return null;
  const values = qualityCriteria.map((key) => finite(raw[key]));
  if (values.some((value) => value === null)) return null;
  return Object.fromEntries(qualityCriteria.map((key, i) => [key, values[i]])) as Record<
    QualityCriterion,
    number
  >;
}

const saoPauloDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });

/** The Monday of a date's week in São Paulo time (as the other trend panels), as YYYY-MM-DD. */
function weekOf(iso: string): string {
  const date = new Date(`${saoPauloDay.format(new Date(iso))}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

/** Every week from the first to the last key, so a week with no score shows as a gap. */
function weekSpan(keys: string[]): string[] {
  if (keys.length === 0) return [];
  const sorted = [...keys].sort();
  const out: string[] = [];
  const cursor = new Date(`${sorted[0]}T00:00:00Z`);
  const last = sorted[sorted.length - 1] as string;
  while (cursor.toISOString().slice(0, 10) <= last) {
    out.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 7);
  }
  return out;
}

function blocks(report: Record<string, unknown>, check: string): boolean {
  const findings = Array.isArray(report.findings) ? report.findings : [];
  return findings.some(
    (finding) => isRecord(finding) && finding.blocking === true && finding.check === check,
  );
}

function blockingCheck(report: Record<string, unknown>): string {
  const findings = Array.isArray(report.findings) ? report.findings : [];
  const blocking = findings.find(
    (finding) =>
      isRecord(finding) && finding.blocking === true && typeof finding.check === "string",
  ) as { check: string } | undefined;
  return blocking?.check ?? "outro";
}

/**
 * The distinct counts of varietyReport (packages/ai/src/evals/variety.ts), the taste regression's
 * own measure, written out here: that module loads the catalog's font files and cannot be
 * bundled by Next. A unit test keeps the two equal.
 */
function varietyOf(directions: QualityInput["directions"]): AiQuality["variety"] {
  // Only identities with the fields the report reads; an older or broken one is left out.
  const identities = directions
    .map((item) => item.identity)
    .filter(
      (identity): identity is Record<string, unknown> & { palette: Record<string, unknown> } =>
        isRecord(identity) &&
        typeof identity.heroVariant === "string" &&
        isRecord(identity.palette) &&
        typeof identity.palette.accent === "string",
    );
  const distinct = (values: unknown[]) => new Set(values.map((value) => String(value))).size;
  const layoutsOf = (identity: Record<string, unknown>) =>
    isRecord(identity.layouts) ? identity.layouts : {};
  const arrangements = identities.flatMap((identity) =>
    Object.entries(layoutsOf(identity)).map(([section, layout]) => {
      const item = isRecord(layout) ? layout : {};
      return `${section}|${item.arrangement}|${item.columns}|${item.look}`;
    }),
  );
  const pieces = identities.flatMap((identity) =>
    isRecord(identity.ornamentPiece) ? [identity.ornamentPiece.fingerprint] : [],
  );
  return {
    directions: identities.length,
    heroes: distinct(identities.map((identity) => identity.heroVariant)),
    compositions: distinct(
      identities.map((i) =>
        [i.personality, i.heroVariant, i.fontPair, i.typeScale, i.shape].join("|"),
      ),
    ),
    fontPairs: distinct(identities.map((identity) => identity.fontPair)),
    palettes: distinct(identities.map((i) => `${i.palette.primary}|${i.palette.accent}`)),
    structures: distinct(
      identities.map((i) => JSON.stringify([i.heroVariant, i.sectionVariants, layoutsOf(i)])),
    ),
    arrangements: distinct(arrangements),
    pieces: distinct(pieces),
  };
}

function learnedOf(rows: QualityInput["learned"]): AiQuality["learned"] {
  const views = rows
    .filter((row) => row.kind === "variant")
    .map((row) => ({
      ref: row.ref,
      weight: finite(row.weight) ?? 1,
      suggested: row.suggested,
      chosen: row.chosen,
      redone: row.redone,
      approved: row.approved,
    }));
  const updatedAt = rows.reduce<string | null>(
    (latest, row) => (latest === null || row.updated_at > latest ? row.updated_at : latest),
    null,
  );
  return {
    rows: views.length,
    up: views
      .filter((row) => row.weight > 1)
      .sort((a, b) => b.weight - a.weight)
      .slice(0, LIST),
    down: views
      .filter((row) => row.weight < 1)
      .sort((a, b) => a.weight - b.weight)
      .slice(0, LIST),
    updatedAt,
  };
}

const STEPS = ["1", "2", "3", "client", "4"] as const;

function stepsOf(reports: QualityInput["reports"]): AiQuality["steps"] {
  const latest = new Map<string, QualityInput["reports"][number]>();
  for (const item of reports) {
    const kept = latest.get(item.siteId);
    if (!kept || item.createdAt > kept.createdAt) latest.set(item.siteId, item);
  }
  const found = new Map<string, { sites: number; checks: Map<string, number> }>();
  for (const { report } of latest.values()) {
    const cascade = isRecord(report.cascade) ? report.cascade : null;
    const stage = finite(cascade?.stage);
    if (!cascade || stage === null) continue;
    const step = stage === 4 && report.clientFix === true ? "client" : String(stage);
    const entry = found.get(step) ?? { sites: 0, checks: new Map() };
    entry.sites += 1;
    const names = new Set(
      (Array.isArray(cascade.stages) ? cascade.stages : []).flatMap((item) =>
        isRecord(item) && Array.isArray(item.checks)
          ? item.checks.filter((check): check is string => typeof check === "string")
          : [],
      ),
    );
    for (const name of names) entry.checks.set(name, (entry.checks.get(name) ?? 0) + 1);
    found.set(step, entry);
  }
  return STEPS.map((step) => {
    const entry = found.get(step);
    return {
      step,
      sites: entry?.sites ?? 0,
      checks: [...(entry?.checks ?? [])]
        .map(([check, count]) => ({ check, count }))
        .sort((a, b) => b.count - a.count || a.check.localeCompare(b.check)),
    };
  });
}

export function summarizeAiQuality(input: QualityInput): AiQuality {
  // A score comes from the critic (agentScore), or from its criteria when only those are stored.
  const scored = input.reports.flatMap((item) => {
    const criteria = criteriaOf(item.report);
    const score =
      finite(item.report.agentScore) ??
      (criteria
        ? Math.round(qualityCriteria.reduce((sum, key) => sum + criteria[key], 0) / 5)
        : null);
    return score === null ? [] : [{ ...item, criteria, score }];
  });
  // The criteria table only averages the reviews that have them (PR 7 on).
  const withCriteria = scored.flatMap((item) => (item.criteria ? [item.criteria] : []));
  const criteria =
    withCriteria.length === 0
      ? null
      : (Object.fromEntries(
          qualityCriteria.map((key) => [key, mean(withCriteria.map((item) => item[key]))]),
        ) as Record<QualityCriterion, number>);
  const weeks = new Map<string, number[]>();
  for (const item of scored) {
    const key = weekOf(item.createdAt);
    weeks.set(key, [...(weeks.get(key) ?? []), item.score]);
  }
  // Each site once among the lowest: the cascade can write several reports for one site.
  const lowestBySite = new Map<string, (typeof scored)[number]>();
  for (const item of scored) {
    const kept = lowestBySite.get(item.siteId);
    if (!kept || item.score < kept.score) lowestBySite.set(item.siteId, item);
  }
  const incidents = input.reports
    // E64: what the client has to change is counted in the steps, not as an incident.
    .filter((item) => item.status === "needsAttention" && item.report.clientFix !== true)
    .map((item) => ({
      siteId: item.siteId,
      subdomain: item.subdomain,
      createdAt: item.createdAt,
      check: blockingCheck(item.report),
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const held = input.reports.filter((item) => item.status === "needsAttention");
  // Sites, not reports: the cascade can write several reports for one site.
  const sitesHeldBy = (check: string) =>
    new Set(held.filter((item) => blocks(item.report, check)).map((item) => item.siteId)).size;
  const brand = { brandColor: sitesHeldBy("brand-color"), logoHeader: sitesHeldBy("logo-header") };
  const look = {
    heroExtraText: sitesHeldBy("hero-extra-text"),
    heroScrimContrast: sitesHeldBy("hero-scrim-contrast"),
    footerFont: sitesHeldBy("footer-font"),
  };
  const byCheck = new Map<string, number>();
  for (const item of incidents) byCheck.set(item.check, (byCheck.get(item.check) ?? 0) + 1);
  return {
    reviews: input.reports.length,
    scored: scored.length,
    criteria,
    meanScore: mean(scored.map((item) => item.score)),
    belowBar: input.reports.filter((item) => item.report.belowBar === true).length,
    escalated: input.reports.filter((item) => item.report.escalated === true).length,
    weekly: weekSpan([...weeks.keys()]).map((key) => ({
      key,
      label: `${key.slice(8, 10)}/${key.slice(5, 7)}`,
      value: mean(weeks.get(key) ?? []),
    })),
    lowest: [...lowestBySite.values()]
      .sort((a, b) => a.score - b.score)
      .slice(0, LIST)
      .map((item) => ({
        siteId: item.siteId,
        subdomain: item.subdomain,
        score: item.score,
        createdAt: item.createdAt,
      })),
    steps: stepsOf(input.reports),
    incidents: {
      byCheck: [...byCheck.entries()]
        .map(([check, count]) => ({ check, count }))
        .sort((a, b) => b.count - a.count || a.check.localeCompare(b.check)),
      latest: incidents.slice(0, LIST),
      brand,
      look,
    },
    variety: varietyOf(input.directions),
    learned: learnedOf(input.learned),
    evalRuns: input.evalRuns.map((run) => ({
      createdAt: run.created_at,
      spentUsd: finite(run.spent_usd) ?? 0,
      capUsd: finite(run.report.capUsd),
      stopped: run.stopped,
      recommendation: isRecord(run.report.recommendation)
        ? (Object.fromEntries(
            Object.entries(run.report.recommendation).filter(
              (entry): entry is [string, string] => typeof entry[1] === "string",
            ),
          ) as Record<string, string>)
        : {},
    })),
    capped: input.capped,
  };
}
