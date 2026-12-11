// E56 PR 8: the visual critic's criteria and their labels, safe for the browser (no engine code).

/** The critic's five criteria (packages/reviewer/src/critic.ts, criticCriteria). */
export const qualityCriteria = [
  "hierarchy",
  "rhythm",
  "legibility",
  "briefFit",
  "imageUse",
] as const;
export type QualityCriterion = (typeof qualityCriteria)[number];

export const criterionLabels: Record<QualityCriterion, string> = {
  hierarchy: "Hierarquia",
  rhythm: "Ritmo",
  legibility: "Legibilidade",
  briefFit: "Coerência com o briefing",
  imageUse: "Uso de imagem",
};
