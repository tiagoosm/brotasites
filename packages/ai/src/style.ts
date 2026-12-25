import { heroTextIssues } from "@brotasites/schema/v1.3";
import { normalize } from "./facts.js";

// The second pass over the copy (docs/ai-and-reviewer.md, Copy): banned phrases from the
// playbooks, generic copy (a hero that says nothing about this business), shouting and markup.

export interface StyleIssue {
  kind: "banned" | "generic" | "exclamation" | "markup" | "long-hero";
  value: string;
  field: string;
}

export function checkStyle(
  fields: Record<string, string>,
  banned: readonly string[],
  specifics: readonly string[],
  heroFields: readonly string[],
  options: { compactHero?: boolean; name?: string } = {},
): StyleIssue[] {
  const issues: StyleIssue[] = [];
  const bannedKeys = banned.map(normalize);
  // A business may be called "Clínica Sorriso Perfeito": its name is a fact, not a cliché.
  const name = normalize(options.name ?? "");
  let exclamations = 0;
  for (const [field, text] of Object.entries(fields)) {
    const plain = name ? normalize(text).replaceAll(name, " ") : normalize(text);
    for (const phrase of bannedKeys) {
      if (new RegExp(`(^|[^\\p{L}])${escapeRegExp(phrase)}($|[^\\p{L}])`, "u").test(plain)) {
        issues.push({ kind: "banned", value: phrase, field });
      }
    }
    // Pages escape text anyway; an answer with markup in it is thrown away all the same.
    if (/[<>]/.test(text)) issues.push({ kind: "markup", value: text, field });
    exclamations += (text.match(/!/g) ?? []).length;
    if (/title$/i.test(field) && text.includes("!")) {
      issues.push({ kind: "exclamation", value: text, field });
    }
  }
  if (exclamations > 1) issues.push({ kind: "exclamation", value: `${exclamations}`, field: "*" });

  // E57 PR 3: a compact hero is at most 7 words and 48 characters, then one sentence of 100.
  if (options.compactHero) {
    const [title = "", subtitle = ""] = heroFields.map((field) => fields[field] ?? "");
    const problems = heroTextIssues({ title, subtitle });
    if (problems.length > 0) {
      issues.push({ kind: "long-hero", value: problems.join(", "), field: "hero" });
    }
  }

  const hero = normalize(heroFields.map((field) => fields[field] ?? "").join(" "));
  const keys = specifics.map(normalize).filter((key) => key.length >= 3);
  // No hero fields (E58 PR 2, the name hero): the hero is not copy, nothing to judge.
  if (heroFields.length > 0 && keys.length > 0 && !keys.some((key) => hero.includes(key))) {
    issues.push({
      kind: "generic",
      value: heroFields.map((f) => fields[f]).join(" / "),
      field: "hero",
    });
  }
  return issues;
}

/**
 * Fields that hand back a playbook example, whole or its start (4 words or more). Two businesses
 * of one trade would get the same sentence. The client's own words are never a copy.
 */
export function copiedExamples(
  fields: Record<string, string>,
  examples: readonly string[],
  clientTexts: readonly string[],
): { field: string; value: string }[] {
  const plain = (text: string) => normalize(text).replace(/[.!?]+$/, "");
  const keys = examples.map(plain);
  const own = new Set(clientTexts.map(plain));
  return Object.entries(fields)
    .filter(([, text]) => {
      const key = plain(text);
      if (key.split(" ").length < 4 || own.has(key)) return false;
      return keys.some((example) => example === key || example.startsWith(`${key} `));
    })
    .map(([field, value]) => ({ field, value }));
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
