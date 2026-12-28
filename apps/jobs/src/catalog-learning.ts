import { learnedWeight, type VariantSignals } from "@brotasites/engine";
import type { PipelineStore } from "./store.js";

// E56 PR 7, the catalog learns from the clients (docs/catalog-promotion.md, "Learned weights").
// Once a day every direction shown in a closed round is counted per variant and per composition: shown,
// chosen, shown in a round the client asked to redo, and chosen on a site the client approved.
// The variants' learned weights reach the engine's draw; the compositions' are kept for the team
// panel. The admin's recommended and retired states always win, and nothing is ever retired here.

export interface LearningRows {
  directions: {
    id: string;
    siteId: string;
    round: number;
    identity: { heroVariant?: string; sectionVariants?: Record<string, string | undefined> };
    compositionKey?: string | null;
  }[];
  sites: {
    id: string;
    round: number;
    approvedDirection: string | null;
    approvedAt: string | null;
  }[];
}

export interface LearnedRow extends VariantSignals {
  kind: "variant" | "composition";
  ref: string;
  weight: number;
}

/** E64: what a drawn direction has in place of a composition of the catalog. */
export const DRAWN_COMPOSITION = "drawn";

/** The longest ref the table takes (catalog_learned_weights.ref). */
const MAX_REF = 80;

export function signalsFrom(rows: LearningRows): LearnedRow[] {
  const sites = new Map(rows.sites.map((site) => [site.id, site]));
  const counts = new Map<string, LearnedRow>();
  const count = (kind: LearnedRow["kind"], ref: string, add: VariantSignals) => {
    if (!ref || ref.length > MAX_REF) return;
    const key = `${kind}|${ref}`;
    const row = counts.get(key) ?? {
      kind,
      ref,
      suggested: 0,
      chosen: 0,
      redone: 0,
      approved: 0,
      weight: 1,
    };
    row.suggested += add.suggested;
    row.chosen += add.chosen;
    row.redone += add.redone;
    row.approved += add.approved;
    counts.set(key, row);
  };
  for (const direction of rows.directions) {
    // E64: a drawn direction says nothing about the catalog.
    if (direction.compositionKey === DRAWN_COMPOSITION) continue;
    const site = sites.get(direction.siteId);
    // Only a closed round says anything: one the client moved on from (they asked for other
    // directions) or the one they chose in. An open round, still being decided or abandoned
    // undecided, is not a rejection.
    const redone = site !== undefined && direction.round < site.round;
    if (!site || (!redone && site.approvedDirection === null)) continue;
    const chosen = site.approvedDirection === direction.id ? 1 : 0;
    const signals: VariantSignals = {
      suggested: 1,
      chosen,
      redone: redone ? 1 : 0,
      approved: chosen && site.approvedAt ? 1 : 0,
    };
    const { heroVariant, sectionVariants = {} } = direction.identity ?? {};
    const variants = new Set(
      [heroVariant, ...Object.values(sectionVariants)].filter((id): id is string => !!id),
    );
    for (const id of variants) count("variant", id, signals);
    if (direction.compositionKey) count("composition", direction.compositionKey, signals);
  }
  return [...counts.values()].map((row) => ({ ...row, weight: learnedWeight(row) }));
}

/** Recomputes every learned weight; returns how many rows were saved. */
export async function runCatalogLearning(
  store: Pick<PipelineStore, "learningRows" | "saveLearnedWeights">,
  log?: (message: string) => void,
): Promise<number> {
  const rows = signalsFrom(await store.learningRows());
  await store.saveLearnedWeights(rows);
  log?.(`catalog learning: ${rows.length} weights saved`);
  return rows.length;
}
