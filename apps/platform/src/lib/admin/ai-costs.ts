import { modelPrices } from "@brotasites/ai/prices";
import { limits } from "@/config/limits";
import { formatUsd } from "@/lib/admin/format";

// E56: the AI cost panel's numbers (Custos): what the prompt cache saved, the month projected
// from the last 7 days, and the warning when the average per site passes the target.

/** What the cached tokens would have cost as fresh input, minus what they cost (USD). */
export function cacheSavingUsd(model: string, cacheReadTokens: number): number {
  const price = modelPrices[model];
  if (!price) return 0;
  return (cacheReadTokens * (price.input - price.cacheRead)) / 1_000_000;
}

export function monthProjectionUsd(last7Usd: number): number {
  return (Number(last7Usd) / 7) * 30;
}

/** The warning text, or null under the target (pt-BR, shown in the panel). */
export function perSiteAlert(
  averageUsd: number | null | undefined,
  limitUsd: number = limits.ai.alertAveragePerSiteUsd,
): string | null {
  if (averageUsd === null || averageUsd === undefined) return null;
  const average = Number(averageUsd);
  if (!(average > limitUsd)) return null;
  return `A média por site está em ${formatUsd(average)}, acima do limite de alerta de ${formatUsd(limitUsd)}. Veja abaixo quais tarefas e modelos pesam mais.`;
}

export const aiTaskLabels: Record<string, string> = {
  brief: "Briefing",
  directions: "Direções",
  copy: "Texto",
  assets: "Imagens",
  classify: "Classificação",
  critic_first: "Primeira crítica",
  critic_final: "Revisor final",
  compliance: "Conformidade",
  repair: "Texto refeito",
  logo_style: "Estilo da logo",
  // Rows written before E56.
  rewrite: "Texto refeito (antigo)",
  review: "Revisor (antigo)",
};

export interface TaskModelCost {
  task: string;
  model: string;
  usd: number;
  calls: number;
  cacheReadTokens: number;
}

export function taskModelRows(rows: TaskModelCost[]) {
  return rows
    .map((row) => ({
      ...row,
      usd: Number(row.usd),
      label: aiTaskLabels[row.task] ?? row.task,
      perCallUsd: row.calls > 0 ? Number(row.usd) / row.calls : 0,
      savingUsd: cacheSavingUsd(row.model, Number(row.cacheReadTokens)),
    }))
    .sort((a, b) => b.usd - a.usd);
}

/**
 * E56 PR 8: where the average AI cost per site sits against the target (US$ 0.70 to 0.90), as a
 * line for the panel (pt-BR); null without sites.
 */
export function costTarget(
  averageUsd: number | null | undefined,
  target: { min: number; max: number } = limits.ai.targetPerSiteUsd,
): { place: "below" | "within" | "above"; text: string } | null {
  if (averageUsd === null || averageUsd === undefined) return null;
  const average = Number(averageUsd);
  if (!Number.isFinite(average)) return null;
  const band = `${formatUsd(target.min)} a ${formatUsd(target.max)}`;
  if (average < target.min) {
    return {
      place: "below",
      text: `Média de ${formatUsd(average)} por site, abaixo da meta (${band}).`,
    };
  }
  if (average <= target.max) {
    return {
      place: "within",
      text: `Média de ${formatUsd(average)} por site, dentro da meta (${band}).`,
    };
  }
  return {
    place: "above",
    text: `Média de ${formatUsd(average)} por site, acima da meta (${band}).`,
  };
}
