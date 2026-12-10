import type { Classification } from "@brotasites/ai/classify";
import { categoryInfo, normalizeSearch, type RiskLevel } from "@brotasites/schema/v1.2";

// E56, the team's queue "Categorias pedidas": a draft catalog row for a request many clients
// make, to paste into packages/schema/src/v1.2/category-data.ts in a pull request. It never
// writes the catalog: a person reviews the id, the synonyms and the vocabulary first.

const RISK_LABEL: Record<RiskLevel, string> = { low: "baixo", medium: "médio", high: "alto" };
const RISK_ORDER: RiskLevel[] = ["low", "medium", "high"];
const REVIEW_MARK: Record<RiskLevel, string> = { low: "", medium: ", R", high: ", M" };
const SKIP = new Set(["de", "da", "do", "das", "dos", "e", "para", "com", "em"]);

const quote = (text: string) => JSON.stringify(text);

export function categorySnippet(
  text: string,
  result: Classification | null,
  confirmedCategory?: string | null,
): string | null {
  if (result?.status !== "found") return null;
  const near = categoryInfo(confirmedCategory ?? "") ?? categoryInfo(result.categoryId);
  if (!near) return null;
  const words = normalizeSearch(text)
    .split(" ")
    .filter((word) => word && !SKIP.has(word));
  if (words.length === 0) return null;
  const clean = text.trim().replace(/\s+/g, " ");
  const label = clean.charAt(0).toLocaleUpperCase("pt-BR") + clean.slice(1);
  const risk =
    RISK_ORDER[Math.max(RISK_ORDER.indexOf(result.risk), RISK_ORDER.indexOf(near.risk))] ??
    "medium";
  return [
    `// categoryRows.${near.family}, perto de: ${near.label} (risco ${RISK_LABEL[risk]})`,
    `[${quote(words.join("-").slice(0, 40).replace(/-+$/, ""))}, ${quote(label)}, "", ${quote(near.vocabulary.join("|"))}${REVIEW_MARK[risk]}],`,
  ].join("\n");
}
