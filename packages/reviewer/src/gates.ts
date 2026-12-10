import { checkFacts, copyFields, copyFromConfig, copyInputFrom, sourceTexts } from "@brotasites/ai";
import { blockedTopic, familyInfo, type SectionId, type SiteConfig } from "@brotasites/schema/v1.2";
import type { Finding } from "./findings.js";

// E56 PR 3, the automatic gates (docs/ai-and-reviewer.md, "Review policy"). They run on every
// site, every round, whatever REVIEW_POLICY says; no variable turns them off. Each finding is a
// measured rule, never an opinion: it goes through the cascade and, if it stays, holds the site.

/** Lowercase, no accents, no invisible characters, single spaces. */
function plain(text: string): string {
  return text
    .replace(/\p{Cf}/gu, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Promises the health councils forbid, whoever writes them (docs/categories.md). */
const healthPromises: RegExp[] = [
  /\bcura(r|mos|do|da|s)?\b/,
  /\bresultados? (garantid[oa]s?|certos?|imediatos?)\b/,
  /\bgarant(e|imos|ia de|ido) (o |um |de )?resultados?\b/,
  /\b(o|a|os|as) melhor(es)?\b/,
  /\bmelhor (que|do que)\b/,
  /\bmais (barat[oa]s?|eficaz(es)?|rapid[oa]s?|segur[oa]s?) (que|do que)\b/,
  /\bsuperior(es)? (a|ao|aos|as)\b/,
  /\b100 ?% (eficaz|garantido|seguro)\b/,
  /\bsem (nenhum )?risco\b/,
];

/** Aesthetics: never a generated before-and-after nor a promised result. */
const beautyPromises: RegExp[] = [
  /\bantes e depois\b/,
  /\bresultados? (garantid[oa]s?|imediatos?|definitivos?)\b/,
];

/** Food claims only the client can make (docs/categories.md, Food). */
const foodClaims: RegExp[] = [
  /\bsem gluten\b/,
  /\bsem lactose\b/,
  /\bsem acucar\b/,
  /\bzero (acucar|gluten|lactose)\b/,
  /\bvegan[oa]s?\b/,
  /\borganic[oa]s?\b/,
  /\b(100 ?% |produtos? |ingredientes? |alimentos? |sucos? )naturais?\b/,
  /\bintegra(l|is)\b/,
  /\bdiet\b/,
];

/** The text fields of the site, by path, plus the business name. */
function textsOf(config: SiteConfig): Record<string, string> {
  return { "business.name": config.business.name, ...copyFields(copyFromConfig(config)) };
}

function sectionOfPath(path: string): SectionId | "page" {
  const [root, id] = path.split(".");
  return root === "sections" && id ? (id as SectionId) : "page";
}

const rewrite = { type: "rewrite-copy" } as const;

/** Images anywhere in the config that show a minor without the guardians' consent. */
function minorsWithoutConsent(value: unknown): number {
  if (Array.isArray(value))
    return value.reduce((sum: number, item) => sum + minorsWithoutConsent(item), 0);
  if (!value || typeof value !== "object") return 0;
  const record = value as Record<string, unknown>;
  const own = record.showsMinor === true && record.minorConsent !== true ? 1 : 0;
  return (
    own + Object.values(record).reduce((sum: number, item) => sum + minorsWithoutConsent(item), 0)
  );
}

/**
 * The gates on the configuration: blocked topics, invented facts and seals, promises by family,
 * food claims, minors and psychology. `form` is the client's own answers, the only source of
 * facts and of claims the client may make.
 */
export function checkGates(config: SiteConfig, form: SiteConfig): Finding[] {
  const findings: Finding[] = [];
  const texts = textsOf(config);
  const sources = sourceTexts(copyInputFrom(form));
  const clientText = plain(sources.join(" \n "));

  for (const [path, text] of Object.entries(texts)) {
    const topic = blockedTopic(text);
    if (!topic) continue;
    const fromClient = blockedTopic(...sources) !== null;
    findings.push({
      check: "blocked-topic",
      severity: "high",
      where: sectionOfPath(path),
      message: `Assunto não aceito no texto (${topic}).`,
      // In the client's own answers no rewrite can help: the site waits for a person.
      ...(fromClient ? { security: true } : { fix: rewrite }),
    });
  }

  for (const issue of checkFacts(copyFields(copyFromConfig(config)), { texts: sources })) {
    findings.push({
      check: "invented-fact",
      severity: "high",
      where: sectionOfPath(issue.field),
      message: `"${issue.value}" não está nas respostas do cliente.`,
      fix: rewrite,
    });
  }

  const family = config.business.family;
  for (const [path, text] of Object.entries(texts)) {
    const value = plain(text);
    if (family === "health") {
      const found = healthPromises.find((pattern) => pattern.test(value));
      if (found) {
        findings.push({
          check: "promise",
          severity: "high",
          where: sectionOfPath(path),
          message: `Promessa proibida em saúde: "${found.exec(value)?.[0]}".`,
          fix: rewrite,
        });
      }
    }
    if (family === "beauty") {
      const found = beautyPromises.find(
        (pattern) => pattern.test(value) && !pattern.test(clientText),
      );
      if (found) {
        findings.push({
          check: "promise",
          severity: "high",
          where: sectionOfPath(path),
          message: `Promessa que o cliente não fez: "${found.exec(value)?.[0]}".`,
          fix: rewrite,
        });
      }
    }
    if (family === "food") {
      const found = foodClaims.find((pattern) => pattern.test(value) && !pattern.test(clientText));
      if (found) {
        findings.push({
          check: "food-claim",
          severity: "high",
          where: sectionOfPath(path),
          message: `"${found.exec(value)?.[0]}" só pode aparecer se o cliente disser.`,
          fix: rewrite,
        });
      }
    }
  }

  if (minorsWithoutConsent(config) > 0) {
    findings.push({
      check: "minor-photo",
      severity: "high",
      security: true,
      where: "page",
      message: "Foto com menor de idade sem a autorização dos responsáveis.",
    });
  }

  const testimonials = config.sections.find((section) => section.id === "depoimentos");
  if (config.business.category === "psicologia" && testimonials?.enabled) {
    findings.push({
      check: "psychology-testimonials",
      severity: "high",
      where: "depoimentos",
      message: "Psicologia nunca mostra depoimentos.",
    });
  }
  return findings;
}

/** The gates on the built page: the professional registration in the footer when required. */
export function checkGatesHtml(html: string, config: SiteConfig): Finding[] {
  if (!familyInfo[config.business.family].requiresRegistration) return [];
  const registration = config.business.registration;
  const footer = /<footer\b[\s\S]*?<\/footer>/i.exec(html)?.[0] ?? "";
  const text = plain(footer.replace(/<[^>]+>/g, " "));
  const present =
    registration &&
    text.includes(plain(registration.council)) &&
    text.includes(plain(registration.number));
  return present
    ? []
    : [
        {
          check: "registration-footer",
          severity: "high",
          where: "page",
          message: "O registro profissional (conselho e número) precisa aparecer no rodapé.",
        },
      ];
}
