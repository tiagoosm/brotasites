import {
  checkStyle,
  copyFields,
  copyFromConfig,
  normalize,
  playbookFor,
  type Usage,
} from "@brotasites/ai";
import type { RiskLevel } from "@brotasites/schema/v1.2";
import { type AnySiteConfig, type SectionId, sectionIds } from "@brotasites/schema/v1.3";
import { z } from "zod";
import type { PageMetrics, Screenshot } from "./browser-checks.js";
import type { Criteria } from "./critic.js";
import type { Finding } from "./findings.js";
import type { FinishCheck } from "./finish.js";

// The reviewer agent (docs/ai-and-reviewer.md, Reviewer 2). A clean context that sees the
// screenshots, the page's text, the content and the client's own answers, and judges what the
// deterministic checks cannot: hierarchy, balance, repetition, generic or AI-sounding copy, fit
// with the business, facts that are not in the form, odd Portuguese. It is a filter and a
// prioritizer, not the final judge, and security never depends on it.

/**
 * E56 PR 3: below this overall score (0-100), or with a high note, the agent's opinion is "below
 * the bar": the cascade tries another composition once and keeps the better score. Opinion never
 * holds a site on its own; the site goes on with the score recorded for sampling.
 */
export const AGENT_SCORE_THRESHOLD = 60;

export const agentCategories = [
  "hierarchy",
  "balance",
  "repetition",
  "generic-copy",
  "fit",
  "invented-fact",
  "portuguese",
  "other",
] as const;

const where = z.enum([...sectionIds, "page"] as [SectionId | "page", ...(SectionId | "page")[]]);

export const agentAnswerSchema = z.strictObject({
  /** E56 PR 3: the page as a whole, 0 (embarrassing) to 100 (ready to show). */
  score: z.int().min(0).max(100),
  findings: z
    .array(
      z.strictObject({
        severity: z.enum(["low", "medium", "high"]),
        category: z.enum(agentCategories),
        where,
        message: z.string().trim().min(1).max(200),
        fix: z.enum(["none", "rewrite-copy", "swap-variant"]),
      }),
    )
    .max(20),
});

export type AgentAnswer = z.infer<typeof agentAnswerSchema>;

export interface AgentInput {
  /** The site as built. */
  config: AnySiteConfig;
  /** The client's own answers, before any AI rewrite: the only source of facts. */
  form: AnySiteConfig;
  /** The built home page. */
  html: string;
  /** Every photographed page (E56 PR 7: each carries its path). */
  screenshots: Screenshot[];
  /** E56 PR 7: every page opened in the browser, the home first; the home alone when absent. */
  pages?: { path: string; html: string }[];
  /** E56 PR 7: what the browser measured per page and width (the simulated critic's input). */
  metrics?: PageMetrics[];
  /** E56 PR 7: the category's risk; a high one always gets the final critic. */
  risk?: RiskLevel;
}

/** E56 PR 7: one metered model call of the critic. */
export interface CriticCall {
  task: "critic_first" | "critic_final";
  model: string;
  usage: Usage;
  costUsd: number;
}

export interface AgentResult {
  findings: Finding[];
  costUsd: number;
  source: "simulated" | "model";
  /** E56 PR 3: the overall score (0-100); absent when the agent did not answer. */
  score?: number;
  /** E56 PR 7: the criteria behind the score; the score is their mean. */
  criteria?: Criteria;
  /** E56 PR 7: the final critic was asked. */
  escalated?: boolean;
  /** Every model call, for the cost log (E24), each under its own task. */
  calls?: CriticCall[];
  /** E57 PR 5: the finish of each section (1 to 5) per page and width (finish.ts). */
  finish?: FinishEntry[];
}

/** E57 PR 5: one section's finish on one page at one width; `missing` names the failed checks. */
export interface FinishEntry {
  path: string;
  width: number;
  section: string;
  score: number;
  missing: FinishCheck[];
  /** The section was a teaser linking to an own page (measured; the models do not say). */
  teaser?: boolean;
}

export interface ReviewerAgent {
  review(input: AgentInput): Promise<AgentResult>;
}

export function findingsFromAnswer(answer: Pick<AgentAnswer, "findings">): Finding[] {
  return answer.findings.map((item) => ({
    check: `agent:${item.category}`,
    severity: item.severity,
    where: item.where,
    message: item.message,
    ...(item.fix === "rewrite-copy"
      ? { fix: { type: "rewrite-copy" as const } }
      : item.fix === "swap-variant" && item.where !== "page"
        ? { fix: { type: "swap-variant" as const, section: item.where } }
        : {}),
  }));
}

/** The simulated agent's score: 100 less a weight per note. */
export function scoreOf(findings: readonly Finding[]): number {
  const weight = { high: 30, medium: 10, low: 2 } as const;
  return Math.max(
    0,
    findings.reduce((score, finding) => score - weight[finding.severity], 100),
  );
}

/** The section of a copy field path ("sections.sobre.content.text" -> "sobre"). */
function sectionOfPath(path: string): Finding["where"] {
  const [root, id] = path.split(".");
  return root === "sections" && (sectionIds as readonly string[]).includes(id ?? "")
    ? (id as SectionId)
    : "page";
}

/** Forms that read as European Portuguese or "tu" where the site speaks to "você". */
const notBrazilian = [
  /\btelem[oó]vel\b/i,
  /\bpequeno-almo[cç]o\b/i,
  /\bautocarro\b/i,
  /\bfrigor[ií]fico\b/i,
  /\bv[oó]s\b/i,
  /\bestais\b/i,
  /\btu (és|tens|podes|queres|vais)\b/i,
  /\bcontacte\b/i,
];

/** Rules in place of the model, for tests, development and CI. */
export class SimulatedReviewerAgent implements ReviewerAgent {
  async review({ config }: AgentInput): Promise<AgentResult> {
    const findings: Finding[] = [];
    const fields = copyFields(copyFromConfig(config));

    const titles = new Map<string, SectionId>();
    for (const section of config.sections) {
      if (!section.enabled || section.id === "hero") continue;
      const title = normalize((section.content as { title?: string }).title ?? "");
      if (!title) continue;
      const first = titles.get(title);
      if (first) {
        findings.push({
          check: "agent:repetition",
          severity: "medium",
          where: section.id,
          message: `O título repete o da seção "${first}".`,
          fix: { type: "rewrite-copy" },
        });
      } else {
        titles.set(title, section.id);
      }
    }

    for (const issue of checkStyle(fields, playbookFor(config.business.family).banned, [], [], {
      name: config.business.name,
    })) {
      if (issue.kind !== "banned") continue;
      findings.push({
        check: "agent:generic-copy",
        severity: "medium",
        where: sectionOfPath(issue.field),
        message: `Frase genérica: "${issue.value}".`,
        fix: { type: "rewrite-copy" },
      });
    }
    for (const [field, text] of Object.entries(fields)) {
      const found = notBrazilian.find((pattern) => pattern.test(text));
      if (found) {
        findings.push({
          check: "agent:portuguese",
          severity: "medium",
          where: sectionOfPath(field),
          message: `Expressão que não soa como português do Brasil: "${found.exec(text)?.[0]}".`,
          fix: { type: "rewrite-copy" },
        });
      }
    }
    return { findings, costUsd: 0, source: "simulated", score: scoreOf(findings) };
  }
}

/** Visible text of the page, without styles or scripts: what the agent reads. */
export function pageText(html: string): string {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<section\b[^>]*\bid="([^"]+)"[^>]*>/gi, "\n\n[seção $1]\n")
    .replace(/<\/(h[1-6]|p|li|dt|dd|div|header|footer)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim()
    .slice(0, 40_000);
}
