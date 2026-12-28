import { readFileSync } from "node:fs";
import { copyFromConfig } from "@brotasites/ai";
import {
  brandColorUsage,
  variants as catalogVariants,
  enforceContrast,
  fitAroundBrand,
  logoHeader,
  type PhotoQuality,
  pageMode,
  type Variant,
} from "@brotasites/catalog";
import {
  allowedVariants,
  applyOverrides,
  type EngineInput,
  effectivePalette,
} from "@brotasites/engine";
import { riskOf } from "@brotasites/schema/v1.2";
import {
  type AnySiteConfig,
  type SectionId,
  safeParseAnySiteConfig,
} from "@brotasites/schema/v1.3";
import { AGENT_SCORE_THRESHOLD, type ReviewerAgent } from "./agent.js";
import { type BrowserResult, checkInBrowser, MAX_BROWSER_PAGES } from "./browser-checks.js";
import type { ComplianceChecker } from "./compliance.js";
import { checkConfig, heroTextFinding, shortenHeroText } from "./config-checks.js";
import { belowBarCriteria, type Criteria } from "./critic.js";
import { type Finding, findingKey, isAgentFinding, originOf } from "./findings.js";
import { checkGates, checkGatesHtml, gateChecks } from "./gates.js";
import { checkBuild, sitePages } from "./html-checks.js";

// The review loop (docs/ai-and-reviewer.md, Reviewer 3). Each round runs the deterministic
// checks (config, built files, browser) and the agent. Fixable findings go back to the
// generator, inside the catalog: another variant for the section, the text rewritten, the
// colors pulled back to AA. At most 2 fix rounds. A security finding stops the loop at once.
//
// E46: only a measured problem holds the site. A deterministic finding (config, build, layout,
// contrast, requests, accessibility, weight) that is high, or that came back after a fix, sends
// the site to the admin queue ("needsAttention") with the report. The agent's findings are
// opinions: they are rewritten once, then kept as notes.
//
// E56 PR 3: the automatic gates (gates.ts) and the compliance task's high findings are measured
// rules, checked every round. The agent's opinion never holds a site:
// a low score or a high note only marks the report
// ("belowBar") so the cascade (apps/jobs) tries another composition, then the site goes on.

export const MAX_FIX_ROUNDS = 2;

export interface BuiltSite {
  distDir: string;
  base?: string;
}

export interface ReviewOptions {
  /** The site to review. */
  config: AnySiteConfig;
  /** The client's own answers, before any AI rewrite: the only source of facts. */
  form: AnySiteConfig;
  build: (config: AnySiteConfig) => Promise<BuiltSite>;
  agent: ReviewerAgent;
  /** The browser checks; checkInBrowser by default. */
  browser?: (site: BuiltSite) => Promise<BrowserResult>;
  /** Rewrites the text, told what was wrong (the AI copy step); without it, copy is not fixable. */
  rewriteCopy?: (config: AnySiteConfig, findings: Finding[]) => Promise<AnySiteConfig>;
  variants?: readonly Variant[];
  maxFixRounds?: number;
  /** E56 PR 3: the compliance task; without it, the gates decide alone. */
  compliance?: ComplianceChecker;
  /** One line per round, without the client's text (Trigger.dev run logs). */
  log?: (message: string) => void;
}

export interface ReviewRound {
  findings: Finding[];
  /** What the generator changed after this round. */
  fixes: string[];
  costUsd: number;
  /** E46: false when the agent was not asked this round (only its own notes were fixed). */
  agent?: boolean;
}

export interface ReviewReport {
  status: "passed" | "changesNeeded" | "needsAttention";
  /** pt-BR, for the admin queue. */
  reason: string;
  config: AnySiteConfig;
  rounds: ReviewRound[];
  /** The findings of the last round. */
  findings: Finding[];
  costUsd: number;
  /**
   * E46: a site held by the review that the team may still send to the client as it is
   * ("Liberar para o cliente"): never after a security finding or an invalid config.
   */
  releasable: boolean;
  /** E56 PR 3: the agent's last overall score (0-100), when it answered. */
  agentScore?: number;
  /** E56 PR 7: the critic's criteria behind the score (the last ones it gave). */
  criteria?: Criteria;
  /** E56 PR 7: the final critic was asked in some round. */
  escalated?: boolean;
  /** E56 PR 3: the agent's opinion is below the bar (score under the threshold, or a high note). */
  belowBar: boolean;
  /** E56 PR 3: whether the compliance task answered; false means the gates decided alone. */
  complianceRan: boolean;
}

/** What the engine needs to pick another variant for a built site. */
export function engineInputOf(config: AnySiteConfig): EngineInput {
  const hasPhoto = config.sections.some(
    (section) =>
      section.enabled &&
      (("image" in section.content && section.content.image) ||
        ("images" in section.content && section.content.images.length > 0)),
  );
  const photos: PhotoQuality = hasPhoto ? "good" : "none";
  return {
    name: config.business.name,
    city: config.business.address.city,
    category: config.business.category,
    family: config.business.family,
    feelings: config.brand.feelings,
    brandColors: config.brand.brandColors,
    hasLogo: Boolean(config.brand.logoAsset),
    photos,
    sections: config.sections.filter((section) => section.enabled).map((section) => section.id),
    round: config.design.round,
  };
}

/** Which fix a deterministic finding gets, when the generator can do something about it. */
function withFix(finding: Finding): Finding {
  if (finding.fix || finding.security) return finding;
  if (
    ["overflow", "cut-off-text", "broken-word", "touch-target"].includes(finding.check) &&
    finding.where !== "page"
  ) {
    return { ...finding, fix: { type: "swap-variant", section: finding.where } };
  }
  if (finding.check === "axe:color-contrast") return { ...finding, fix: { type: "repair-colors" } };
  return finding;
}

function swapVariant(
  config: AnySiteConfig,
  section: SectionId,
  variants: readonly Variant[],
): string | undefined {
  const identity = config.design.identity;
  if (!identity) return undefined;
  const current = section === "hero" ? identity.heroVariant : identity.sectionVariants[section];
  const options = allowedVariants(
    variants,
    section,
    engineInputOf(config),
    identity.personality,
  ).map((variant) => variant.id);
  const others = options.filter((id) => id !== current);
  if (others.length === 0) return undefined;
  // The next one after the current, so repeated swaps walk the list.
  const index = current ? options.indexOf(current) : -1;
  return options.slice(index + 1).find((id) => id !== current) ?? others[0];
}

/**
 * E57 PR 1: puts the client's chosen colors back on the identity palette and moves only their
 * neighbors (`fitAroundBrand`), then records the usage again.
 */
function restoreBrandColors(config: AnySiteConfig): AnySiteConfig {
  const identity = config.design.identity;
  if (config.schemaVersion !== "1.3" || !identity || config.brand.brandColors.length === 0) {
    return config;
  }
  // E59 PR 2: an evolved or contrast palette is repaired around its own primary and accent.
  const rule = config.brand.colorUsage?.rule;
  const palette = fitAroundBrand(
    identity.palette,
    rule ? [identity.palette.primary, identity.palette.accent] : config.brand.brandColors,
    pageMode(identity.palette.background),
  );
  return {
    ...config,
    brand: {
      ...config.brand,
      colorUsage: brandColorUsage(config.brand.brandColors, palette, rule),
    },
    design: { ...config.design, identity: { ...identity, palette } },
  };
}

function repairColors(config: AnySiteConfig): AnySiteConfig {
  const design = config.design;
  if (!design.identity) return config;
  if (design.overrides.colors && Object.keys(design.overrides.colors).length > 0) {
    if (design.directionStatus === "approved") {
      return {
        ...config,
        design: applyOverrides(
          { ...design, overrides: { ...design.overrides, colors: {} } },
          { colors: design.overrides.colors },
          {
            repair: true,
            // E57 PR 1: repaired around the chosen colors, never moving them.
            ...(config.schemaVersion === "1.3" && config.brand.colorUsage
              ? {
                  brandColors: config.brand.brandColors,
                  keepPage: config.brand.colorUsage.rule === "contrast",
                }
              : {}),
          },
        ),
      };
    }
    return {
      ...config,
      design: { ...design, overrides: { ...design.overrides, colors: undefined } },
    };
  }
  // E57 PR 1: a palette built around the client's colors is repaired around them again;
  // enforceContrast would move a pale brand primary.
  if (config.schemaVersion === "1.3" && config.brand.colorUsage) return restoreBrandColors(config);
  return {
    ...config,
    design: {
      ...design,
      identity: { ...design.identity, palette: enforceContrast(design.identity.palette) },
    },
  };
}

/** E57 PR 2: the header decision again, from the stored logo facts and the final palette. */
function rederiveLogoHeader(config: AnySiteConfig): AnySiteConfig {
  if (config.schemaVersion !== "1.3" || !config.brand.logo) return config;
  const palette = effectivePalette(config.design);
  if (!palette) return config;
  const logo = config.brand.logo;
  return {
    ...config,
    brand: { ...config.brand, logo: { ...logo, header: logoHeader(logo.facts, palette) } },
  };
}

/** Exported for tests. */
export async function applyFixes(
  config: AnySiteConfig,
  findings: Finding[],
  options: ReviewOptions,
  variants: readonly Variant[],
): Promise<{ config: AnySiteConfig; fixes: string[] }> {
  let next = config;
  const fixes: string[] = [];
  const swapped = new Set<SectionId>();
  for (const finding of findings) {
    const fix = finding.fix;
    if (fix?.type !== "swap-variant" || swapped.has(fix.section)) continue;
    const id = swapVariant(next, fix.section, variants);
    const identity = next.design.identity;
    if (!id || !identity) continue;
    swapped.add(fix.section);
    // E56 PR 6b: a layout draws the section whatever its variant, so the swap removes it.
    const { [fix.section as keyof NonNullable<typeof identity.layouts>]: _dropped, ...layouts } =
      identity.layouts ?? {};
    const nextIdentity =
      fix.section === "hero"
        ? { ...identity, heroVariant: id }
        : {
            ...identity,
            sectionVariants: { ...identity.sectionVariants, [fix.section]: id },
            ...(identity.layouts ? { layouts } : {}),
          };
    next = { ...next, design: { ...next.design, identity: nextIdentity } };
    fixes.push(`${fix.section}: variante trocada para ${id}`);
  }
  if (findings.some((finding) => finding.check === "brand-color")) {
    next = restoreBrandColors(next);
    fixes.push("cores da marca restauradas");
  }
  if (
    findings.some(
      (finding) => finding.fix?.type === "repair-colors" && finding.check !== "brand-color",
    )
  ) {
    next = repairColors(next);
    fixes.push("cores ajustadas para contraste AA");
  }
  // E57 PR 2: after any color repair, so the header follows the palette the site is built with.
  if (findings.some((finding) => finding.fix?.type === "logo-header")) {
    next = rederiveLogoHeader(next);
    fixes.push("cabeçalho refeito a partir da logo");
  }
  // E57 PR 3: before the copy rewrite, so a rewrite starts from the short hero.
  // checkConfig already hands the loop the shortened config; the fix counts once the text fits.
  if (findings.some((finding) => finding.fix?.type === "hero-text")) {
    next = shortenHeroText(next);
    if (!heroTextFinding(next)) fixes.push("texto do topo encurtado");
  }
  const copyFindings = findings.filter((finding) => finding.fix?.type === "rewrite-copy");
  if (copyFindings.length > 0 && options.rewriteCopy) {
    next = await options.rewriteCopy(next, copyFindings);
    fixes.push("textos reescritos");
  }
  return { config: next, fixes };
}

/** "round 2: 1 check (overflow), 2 agent (fit, repetition)": counts and categories only. */
function roundLine(round: number, findings: Finding[], agent: boolean): string {
  const describe = (items: Finding[], prefix = "") =>
    `${items.length}${items.length > 0 ? ` (${[...new Set(items.map((f) => f.check.slice(prefix.length)))].join(", ")})` : ""}`;
  const checks = findings.filter((finding) => !isAgentFinding(finding));
  const agentFindings = findings.filter(isAgentFinding);
  return `review round ${round}: ${describe(checks)} check, ${agent ? describe(agentFindings, "agent:") : "skipped"} agent`;
}

export async function reviewSite(options: ReviewOptions): Promise<ReviewReport> {
  const variants = options.variants ?? catalogVariants;
  const maxFixRounds = options.maxFixRounds ?? MAX_FIX_ROUNDS;
  const browser =
    options.browser ?? ((site: BuiltSite) => checkInBrowser(site.distDir, { base: site.base }));
  const rounds: ReviewRound[] = [];
  // Deterministic findings only: an agent note in other words is not "the same problem back".
  const seen = new Map<string, number>();
  // The agent's notes already sent to the generator once: never a second time.
  const agentFixed = new Set<string>();
  let askAgent = true;
  let config = options.config;
  let costUsd = 0;
  let agentScore: number | undefined;
  let agentCriteria: Criteria | undefined;
  let escalated = false;
  let complianceRan = false;
  // The compliance task reads the text: asked again only when the text changed.
  let complianceText: string | undefined;
  let complianceFindings: Finding[] = [];

  const label = (finding: Finding, blocking: ReadonlySet<Finding>): Finding => ({
    ...finding,
    origin: originOf(finding),
    blocking: blocking.has(finding),
  });
  const finish = (
    status: ReviewReport["status"],
    reason: string,
    findings: Finding[],
    blocking: readonly Finding[] = [],
    releasable = status === "needsAttention",
  ): ReviewReport => {
    const held = new Set(blocking);
    const notes = findings.filter(isAgentFinding);
    return {
      status,
      reason,
      config,
      rounds: rounds.map((round) => ({
        ...round,
        findings: round.findings.map((finding) => label(finding, held)),
      })),
      findings: findings.map((finding) => label(finding, held)),
      costUsd,
      releasable,
      ...(agentScore !== undefined ? { agentScore } : {}),
      ...(agentCriteria ? { criteria: agentCriteria } : {}),
      escalated,
      belowBar:
        (agentScore !== undefined && agentScore < AGENT_SCORE_THRESHOLD) ||
        (agentCriteria !== undefined && belowBarCriteria(agentCriteria)) ||
        notes.some((finding) => finding.check.startsWith("agent:") && finding.severity === "high"),
      complianceRan,
    };
  };

  for (let round = 0; round <= maxFixRounds; round++) {
    const checked = checkConfig(config);
    let findings = checked.findings;
    let roundCost = 0;
    let agentRan = false;
    if (checked.config) {
      config = checked.config;
      findings.push(...checkGates(config, options.form));
      const site = await options.build(config);
      findings.push(...checkBuild(site.distDir, { base: site.base }));
      // The text gates read every page (E56: 1.3 sites have more than one); one finding each.
      // The reviewer agent reads the home page, as before.
      const builtPages = sitePages(site.distDir).map((page) => ({
        path: `/${page.path}`,
        html: readFileSync(page.file, "utf8"),
      }));
      const htmls = builtPages.map((page) => page.html);
      const html = htmls[0] ?? "";
      const gateKeys = new Set<string>();
      for (const pageHtml of htmls) {
        for (const finding of checkGatesHtml(pageHtml, config, options.form)) {
          const key = `${finding.check}|${finding.message}`;
          if (gateKeys.has(key)) continue;
          gateKeys.add(key);
          findings.push(finding);
        }
      }
      const inBrowser = await browser(site);
      findings.push(...inBrowser.findings);
      if (options.compliance && !findings.some((finding) => finding.security)) {
        const text = JSON.stringify(copyFromConfig(config));
        if (text !== complianceText) {
          const result = await options.compliance.check({ config, form: options.form });
          complianceText = text;
          complianceFindings = result.findings;
          complianceRan = result.ran;
          roundCost += result.costUsd;
        }
        findings.push(...complianceFindings);
      }
      if (askAgent && !findings.some((finding) => finding.security)) {
        const agent = await options.agent.review({
          config,
          form: options.form,
          html,
          screenshots: inBrowser.screenshots,
          // E56 PR 7: the critic sees the pages the browser checked (the home and up to 7 more),
          // what it measured there and the risk.
          pages: builtPages.slice(0, MAX_BROWSER_PAGES),
          metrics: inBrowser.metrics,
          risk: riskOf(config.business.category ?? "outro"),
        });
        findings.push(...agent.findings);
        roundCost += agent.costUsd;
        if (agent.score !== undefined) agentScore = agent.score;
        if (agent.criteria) agentCriteria = agent.criteria;
        if (agent.escalated) escalated = true;
        agentRan = true;
      }
    }
    findings = findings.map(withFix);
    costUsd += roundCost;
    options.log?.(roundLine(round, findings, agentRan));

    for (const finding of findings) {
      if (isAgentFinding(finding)) continue;
      seen.set(findingKey(finding), (seen.get(findingKey(finding)) ?? 0) + 1);
    }

    const security = findings.filter((finding) => finding.security);
    if (security.length > 0) {
      rounds.push({ findings, fixes: [], costUsd: roundCost, agent: agentRan });
      return finish(
        "needsAttention",
        "Problema de segurança: o site não pode ser publicado sem revisão.",
        findings,
        security,
        false,
      );
    }
    if (!checked.config) {
      // Colors the client picked that break AA are the one invalid config the loop can fix.
      // A compact hero past its limits does not stop it: the next round shortens the text again.
      if (
        round < maxFixRounds &&
        findings.some((finding) => finding.fix?.type === "repair-colors") &&
        findings.every(
          (finding) => finding.fix?.type === "repair-colors" || finding.fix?.type === "hero-text",
        )
      ) {
        config = repairColors(config);
        const heroText = findings.some((finding) => finding.fix?.type === "hero-text");
        if (heroText) config = shortenHeroText(config);
        rounds.push({
          findings,
          fixes: [
            "cores ajustadas para contraste AA",
            ...(heroText && !heroTextFinding(config) ? ["texto do topo encurtado"] : []),
          ],
          costUsd: roundCost,
          agent: agentRan,
        });
        continue;
      }
      rounds.push({ findings, fixes: [], costUsd: roundCost, agent: agentRan });
      return finish(
        "needsAttention",
        "A configuração do site é inválida.",
        findings,
        findings,
        false,
      );
    }
    const fixable = findings.filter(
      (finding) =>
        finding.fix &&
        finding.severity !== "low" &&
        !(isAgentFinding(finding) && agentFixed.has(findingKey(finding))),
    );
    if (fixable.length === 0 || round === maxFixRounds) {
      rounds.push({ findings, fixes: [], costUsd: roundCost, agent: agentRan });
      break;
    }
    const applied = await applyFixes(config, fixable, options, variants);
    rounds.push({ findings, fixes: applied.fixes, costUsd: roundCost, agent: agentRan });
    if (applied.fixes.length === 0) break;
    const valid = safeParseAnySiteConfig(applied.config);
    if (!valid.success) break;
    config = valid.data;
    for (const finding of fixable) if (isAgentFinding(finding)) agentFixed.add(findingKey(finding));
    // The agent looks again only when a measured problem changed the page: a second opinion on
    // its own notes costs a call and rarely ends at zero.
    askAgent = fixable.some((finding) => !isAgentFinding(finding));
  }

  const lastRound = rounds.at(-1);
  // When the agent was not asked in the last round, its latest notes still go to the person.
  const lastNotes =
    lastRound?.agent === false
      ? (rounds.findLast((item) => item.agent)?.findings.filter(isAgentFinding) ?? [])
      : [];
  const last = [...(lastRound?.findings ?? []), ...lastNotes];
  const checks = last.filter((finding) => !isAgentFinding(finding));
  const notes = last.filter(isAgentFinding);
  const high = checks.filter((finding) => finding.severity === "high");
  const returned = checks.filter(
    (finding) => finding.severity === "medium" && (seen.get(findingKey(finding)) ?? 0) > 1,
  );
  if (high.length > 0 || returned.length > 0) {
    return finish(
      "needsAttention",
      high.length > 0
        ? `${high.length} problema(s) grave(s) continuam depois das correções.`
        : `${returned.length} problema(s) voltaram depois das correções.`,
      last,
      [...high, ...returned],
      // E64: nobody waives a gate.
      ![...high, ...returned].some((finding) => gateChecks.has(finding.check)),
    );
  }
  if (checks.some((finding) => finding.severity === "medium")) {
    return finish("changesNeeded", "Ajustes recomendados antes de publicar.", last);
  }
  if (notes.some((finding) => finding.severity !== "low")) {
    return finish(
      "changesNeeded",
      "Observações do revisor automático para a pessoa conferir.",
      last,
    );
  }
  return finish("passed", "Nenhum problema relevante.", last);
}
