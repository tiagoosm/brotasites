import type { SectionId } from "@brotasites/schema/v1.2";

// What the reviewer reports (docs/ai-and-reviewer.md, Reviewer). Every check, deterministic or
// the agent's, returns findings in this shape. Messages are shown in the admin queue (pt-BR).

export type Severity = "low" | "medium" | "high";

/** What the generator can do about a finding without leaving the catalog. */
export type Fix =
  | { type: "swap-variant"; section: SectionId }
  | { type: "rewrite-copy" }
  | { type: "repair-colors" }
  /** E57 PR 2: re-derive the stored header decision from the logo and the final palette. */
  | { type: "logo-header" }
  /** E57 PR 3: shorten a compact hero's title and subtitle to the limits (`shortenHero`). */
  | { type: "hero-text" };

export interface Finding {
  /** The check that found it ("overflow", "external-request", "agent:repetition", ...). */
  check: string;
  severity: Severity;
  /** Security findings never go through the fix loop. */
  security?: boolean;
  /** A section id, or "page" for the whole page. */
  where: SectionId | "page";
  /** Viewport width in px, for checks that depend on it. */
  width?: number;
  message: string;
  fix?: Fix;
  /**
   * E64: the problem is in the client's own answers and no rewrite can solve it: what the client
   * has to change, one sentence in pt-BR, never the team's work.
   */
  clientFix?: string;
  /**
   * E46, set on the stored report: "check" for the deterministic checks (measured, the same
   * every time), "agent" for the reviewer agent's opinion (for the person to check).
   */
  origin?: FindingOrigin;
  /** E46, set on the stored report: whether this finding held the site (needsAttention). */
  blocking?: boolean;
}

export type FindingOrigin = "check" | "agent";

export const severityRank: Record<Severity, number> = { low: 0, medium: 1, high: 2 };

/** Same check in the same place: the same finding, whatever the wording or width. */
export function findingKey(finding: Finding): string {
  return `${finding.check}|${finding.where}`;
}

/**
 * E46: the agent's findings are opinions; everything else is a measured check. E56 PR 3: a
 * compliance finding below high is a note too; a high one is a rule violation.
 */
export function isAgentFinding(finding: Finding): boolean {
  return (
    finding.check.startsWith("agent:") ||
    (finding.check.startsWith("compliance:") && finding.severity !== "high")
  );
}

export function originOf(finding: Finding): FindingOrigin {
  return isAgentFinding(finding) ? "agent" : "check";
}
