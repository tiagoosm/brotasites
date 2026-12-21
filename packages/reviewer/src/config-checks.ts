import {
  brandRuleBroken,
  type LogoPalette,
  logoHeader,
  logoReads,
  uniqueBrandColors,
} from "@brotasites/catalog";
import { effectivePalette } from "@brotasites/engine";
import {
  type AnySiteConfig,
  contrastIssues,
  type HeroTextIssue,
  heroTextIssues,
  type NameHeroIssue,
  nameHeroIssues,
  type Section,
  safeParseAnySiteConfig,
  shortenHero,
  withNameHero,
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

const heroIssuePhrases: Record<HeroTextIssue, string> = {
  "title-words": "título com mais de 7 palavras",
  "title-chars": "título com mais de 48 caracteres",
  "subtitle-chars": "frase com mais de 100 caracteres",
  "subtitle-sentences": "mais de uma frase",
};

interface HeroShape {
  design?: { heroText?: unknown };
  sections?: { id?: unknown; content?: { title?: unknown; subtitle?: unknown } }[];
  ai?: { userEditedFields?: unknown };
}

const compactHeroText = (config: HeroShape) => {
  if (config.design?.heroText !== "compact") return undefined;
  const index = config.sections?.findIndex((section) => section.id === "hero") ?? -1;
  const content = index >= 0 ? config.sections?.[index]?.content : undefined;
  if (typeof content?.title !== "string") return undefined;
  // The subtitle is optional: a long title alone still gets the finding and the fix.
  const subtitle = typeof content.subtitle === "string" ? content.subtitle : undefined;
  return { index, title: content.title, subtitle };
};

/**
 * E57 PR 3: a compact hero (`design.heroText: "compact"`) shortened to the limits with
 * `shortenHero`. A field the client edited by hand (`ai.userEditedFields`) is never rewritten.
 * Anything else is returned as it came.
 */
export function shortenHeroText<T>(config: T): T {
  // E58 PR 2: a name hero's text is re-derived from the answers (the name, the services).
  const named = nameHeroOf(config);
  if (named) return nameHeroIssues(named).length > 0 ? (withNameHero(named) as T) : config;
  const shape = config as HeroShape;
  const hero = compactHeroText(shape);
  if (!hero || heroTextIssues(hero).length === 0) return config;
  const edited = new Set(
    Array.isArray(shape.ai?.userEditedFields) ? (shape.ai.userEditedFields as string[]) : [],
  );
  const short = shortenHero({
    title: hero.title,
    ...(hero.subtitle !== undefined ? { subtitle: hero.subtitle } : {}),
  });
  const title = edited.has("sections.hero.content.title") ? hero.title : short.title;
  const subtitle = edited.has("sections.hero.content.subtitle") ? hero.subtitle : short.subtitle;
  if (title === hero.title && subtitle === hero.subtitle) return config;
  const sections = [...(shape.sections ?? [])];
  const section = sections[hero.index];
  sections[hero.index] = {
    ...section,
    content: {
      ...section?.content,
      title,
      ...(subtitle !== undefined ? { subtitle } : {}),
    },
  };
  return { ...config, sections } as T;
}

const nameHeroPhrases: Record<NameHeroIssue, string> = {
  title: "título diferente do nome do negócio",
  items: "linha com mais de 3 itens",
  "item-words": "item com mais de 4 palavras",
  chars: "linha com mais de 48 caracteres",
  "foreign-word": "palavras que não vieram das respostas",
  shape: "linha que não lista os serviços nem o tipo de negócio",
};

type NameHeroConfig = Parameters<typeof withNameHero>[0];

/** The config when it carries a name hero with the fields the check reads, else undefined. */
function nameHeroOf(input: unknown): NameHeroConfig | undefined {
  if (typeof input !== "object" || input === null) return undefined;
  const config = input as Partial<NameHeroConfig> & { design?: { heroText?: unknown } };
  if (config.design?.heroText !== "name") return undefined;
  if (typeof config.business?.name !== "string" || !Array.isArray(config.sections))
    return undefined;
  return config as NameHeroConfig;
}

/** The hero-text finding for a compact hero past its limits, if any. */
export function heroTextFinding(input: unknown): Finding | undefined {
  if (typeof input !== "object" || input === null) return undefined;
  const named = nameHeroOf(input);
  if (named) {
    const problems = nameHeroIssues(named);
    if (problems.length === 0) return undefined;
    return {
      check: "hero-text",
      severity: "high",
      where: "hero",
      message: `Texto do topo fora das respostas (${problems.map((item) => nameHeroPhrases[item]).join(", ")}).`,
      fix: { type: "hero-text" },
    };
  }
  const hero = compactHeroText(input as HeroShape);
  const issues = hero ? heroTextIssues(hero) : [];
  if (issues.length === 0) return undefined;
  return {
    check: "hero-text",
    severity: "high",
    where: "hero",
    message: `Texto do topo passa do limite (${issues.map((issue) => heroIssuePhrases[issue]).join(", ")}).`,
    fix: { type: "hero-text" },
  };
}

export function checkConfig(input: unknown): { config?: AnySiteConfig; findings: Finding[] } {
  // E57 PR 3: a compact hero past its limits is a repairable finding, not a schema failure. The
  // rest of the checks (and the build) run on the shortened text; the fix makes it stick.
  const heroText = heroTextFinding(input);
  const result = checkParsed(heroText ? shortenHeroText(input) : input);
  if (heroText) result.findings.unshift(heroText);
  return result;
}

function checkParsed(input: unknown): { config?: AnySiteConfig; findings: Finding[] } {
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

  const usage = config.schemaVersion === "1.3" ? config.brand.colorUsage : undefined;
  const drawn = config.design.identity?.palette;
  const broken =
    usage?.rule && drawn ? brandRuleBroken(usage.rule, config.brand.brandColors, drawn) : undefined;
  if (broken) {
    // E59 PR 2: a note for the team, never a block: only "Do seu jeito" promises the exact colors.
    findings.push({
      check: "brand-rule",
      severity: "low",
      where: "page",
      message: `Cores fora da regra da direção: ${broken}`,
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
 * A site with another rule (E59 PR 2) is checked by `brand-rule` instead.
 * Returns what moved, in pt-BR, or undefined.
 */
export function brandColorMoved(config: AnySiteConfig): string | undefined {
  if (config.schemaVersion !== "1.3" || !config.brand.colorUsage) return undefined;
  if (config.brand.colorUsage.rule) return undefined;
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
