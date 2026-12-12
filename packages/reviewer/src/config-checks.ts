import { type LogoPalette, logoHeader, logoReads, uniqueBrandColors } from "@brotasites/catalog";
import { effectivePalette } from "@brotasites/engine";
import {
  type AnySiteConfig,
  contrastIssues,
  type Section,
  safeParseAnySiteConfig,
} from "@brotasites/schema/v1.3";
import type { Finding } from "./findings.js";

// Checks on the configuration, before any build: the schema, AA contrast on the colors the site
// is built with, empty sections and text that may have been cut at a field's limit.

const sectionOf = (path: readonly PropertyKey[], config: unknown): Finding["where"] => {
  if (path[0] !== "sections" || typeof path[1] !== "number") return "page";
  const sections = (config as { sections?: { id?: string }[] }).sections;
  return (sections?.[path[1]]?.id as Finding["where"]) ?? "page";
};

/** Fields with a limit where a text exactly at the limit, without a final stop, looks cut. */
const limits: [string, (section: Section) => string | undefined, number][] = [
  ["hero", (s) => (s.id === "hero" ? s.content.subtitle : undefined), 200],
  ["sobre", (s) => (s.id === "sobre" ? s.content.text : undefined), 800],
  ["cta-final", (s) => (s.id === "cta-final" ? s.content.subtitle : undefined), 160],
];

export function checkConfig(input: unknown): { config?: AnySiteConfig; findings: Finding[] } {
  const parsed = safeParseAnySiteConfig(input);
  if (!parsed.success) {
    return {
      findings: parsed.error.issues.map((issue) => ({
        check:
          issue.path.includes("palette") || issue.path.includes("colors") ? "contrast" : "schema",
        severity: "high" as const,
        where: sectionOf(issue.path, input),
        message: `${issue.path.join(".") || "configuração"}: ${issue.message}`,
        ...(issue.path.includes("colors") ? { fix: { type: "repair-colors" as const } } : {}),
      })),
    };
  }
  const config = parsed.data;
  const findings: Finding[] = [];

  const palette = effectivePalette(config.design);
  if (!palette) {
    findings.push({
      check: "schema",
      severity: "high",
      where: "page",
      message: "O site não tem identidade visual: escolha uma direção antes de gerar.",
    });
  } else {
    for (const [fg, bg] of contrastIssues(palette)) {
      findings.push({
        check: "contrast",
        severity: "high",
        where: "page",
        message: `Contraste abaixo de AA entre ${fg} e ${bg}.`,
        fix: { type: "repair-colors" },
      });
    }
  }

  const moved = brandColorMoved(config);
  if (moved) {
    findings.push({
      check: "brand-color",
      severity: "high",
      where: "page",
      message: `Cor da marca alterada: ${moved}`,
      fix: { type: "repair-colors" },
    });
  }

  if (palette && logoHeaderWrong(config, palette)) {
    findings.push({
      check: "logo-header",
      severity: "high",
      where: "page",
      message: "Logo com contraste ruim no cabeçalho.",
      fix: { type: "logo-header" },
    });
  }

  for (const section of config.sections) {
    if (!section.enabled) continue;
    if (section.id === "sobre" && section.content.text.trim() === "") {
      findings.push({
        check: "empty-section",
        severity: "medium",
        where: "sobre",
        message: 'A seção "Sobre" está ligada, mas sem texto.',
        fix: { type: "rewrite-copy" },
      });
    }
    if (
      section.id === "servicos" &&
      section.content.items.every((item) => !item.description && !item.price)
    ) {
      findings.push({
        check: "empty-section",
        severity: "low",
        where: "servicos",
        message: "Os serviços só têm nome: uma descrição curta ajuda o visitante.",
        fix: { type: "rewrite-copy" },
      });
    }
    for (const [id, pick, max] of limits) {
      const text = section.id === id ? pick(section) : undefined;
      if (text && text.length >= max && !/[.!?…)"”]$/.test(text.trim())) {
        findings.push({
          check: "cut-off-text",
          severity: "medium",
          where: section.id,
          message: `O texto chegou ao limite de ${max} caracteres e parece cortado.`,
          fix: { type: "rewrite-copy" },
        });
      }
    }
  }
  return { config, findings };
}

/**
 * E57 PR 1: a 1.3 site that recorded `brand.colorUsage` must keep the client's chosen colors
 * exactly in its identity palette (1st primary, 2nd accent), and the record must list each of
 * them. Colors the client changed after approval are their own choice and are not checked.
 * Returns what moved, in pt-BR, or undefined.
 */
export function brandColorMoved(config: AnySiteConfig): string | undefined {
  if (config.schemaVersion !== "1.3" || !config.brand.colorUsage) return undefined;
  const palette = config.design.identity?.palette;
  if (!palette) return undefined;
  const [primary, support] = uniqueBrandColors(config.brand.brandColors);
  if (primary && palette.primary !== primary) {
    return `a cor principal deveria ser ${primary} e está ${palette.primary}.`;
  }
  if (support && palette.accent !== support) {
    return `a segunda cor deveria ser ${support} e está ${palette.accent}.`;
  }
  const recorded = new Set(config.brand.colorUsage.colors.map((color) => color.hex));
  const missing = uniqueBrandColors(config.brand.brandColors).filter((hex) => !recorded.has(hex));
  return missing.length > 0 ? `${missing.join(", ")} não aparece no registro de uso.` : undefined;
}

/**
 * E57 PR 2: a 1.3 site with `brand.logo` must carry the header decision its logo and its final
 * palette (overrides included) give, set a complex logo on a plate, and have the logo read on
 * the header. Sites without the decision (drawn before E57 PR 2, or 1.2) are not checked.
 */
export function logoHeaderWrong(config: AnySiteConfig, palette: LogoPalette): boolean {
  if (config.schemaVersion !== "1.3" || !config.brand.logo) return false;
  const { facts, header } = config.brand.logo;
  if (facts.background.kind === "complex" && header.plate === null) return true;
  if (!logoReads(header, facts)) return true;
  return JSON.stringify(logoHeader(facts, palette)) !== JSON.stringify(header);
}
