import { checkFacts, copyFields, copyFromConfig, copyInputFrom, sourceTexts } from "@brotasites/ai";
import {
  type AnySiteConfig,
  blockedTopic,
  familyInfo,
  foldText,
  type SectionId,
} from "@brotasites/schema/v1.3";
import { pageText } from "./agent.js";
import type { Finding } from "./findings.js";

// E56 PR 3, the automatic gates (docs/ai-and-reviewer.md, "Review policy"). They run on every
// site, every round; no variable turns them off. Each finding is a measured rule, never an
// opinion: it goes through the cascade and, if it stays, holds the site. When the problem is in
// the client's own answers, the finding says what the client has to change (E64, `clientFix`).

/** The gates' check names: a site one of them holds is never released by hand. */
export const gateChecks: ReadonlySet<string> = new Set([
  "blocked-topic",
  "invented-fact",
  "promise",
  "food-claim",
  "minor-photo",
  "psychology-testimonials",
  "registration-footer",
]);

const topicFix = (topic: string) =>
  `tire dos seus textos o que fala de ${topic}, um assunto que não aceitamos nos sites.`;
const promiseFix = (phrase: string) =>
  `troque “${phrase}” nos seus textos: esse tipo de promessa não é permitido no seu ramo.`;

/** Lowercase, no accents, no invisible characters, look-alike letters as Latin, single spaces. */
function plain(text: string): string {
  return foldText(text).toLowerCase().replace(/\s+/g, " ").trim();
}

/** Promises the health councils forbid, whoever writes them (docs/categories.md). */
// Narrow on purpose (review of E56 PR 3): "a melhor forma de cuidar" or "a cura das feridas" are
// ordinary sentences; the rules catch the claim, not the word.
const professional =
  "(clinica|consultorio|dentista|medic[oa]|tratamento|terapia|profissional|atendimento|fisioterapeuta|fisioterapia|nutricionista|psicolog[oa]|especialista|equipe|cuidado)s?";
const healthPromises: RegExp[] = [
  /\bcura (garantida|definitiva|total|completa|certa)\b/,
  /(^|[.!?] )cura\b/,
  /\bcura (da|de|do|para) (sua |seu )?(dor|dores|doenca|ansiedade|depressao|insonia|lesao|lesoes|hernia|enxaqueca|vicio)/,
  /\b(garant\w*|promet\w*) (a |uma )?cura\b/,
  /\b(curamos|curar (a|o|sua|seu|suas|seus))\b/,
  /\bresultados? (garantid[oa]s?|certos?|imediatos?)\b/,
  /\bgarant(e|imos|ia de|ido) (o |um |de )?resultados?\b/,
  new RegExp(`\\b(o|a|os|as) melhor(es)? ${professional}\\b`),
  /\b(o|a|os|as) melhor(es)? (da|do|de) (cidade|regiao|bairro|brasil|estado|santa|sao)\b/,
  /\bmelhor (que|do que)\b/,
  /\bmais (barat[oa]s?|eficaz(es)?|rapid[oa]s?|segur[oa]s?) (que|do que)\b/,
  /\bsuperior(es)? (a|ao|aos|as) (outr|concorr|qualquer|demais|tod)\w*/,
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
  /\b(pao|paes|farinha|arroz|massas?|biscoitos?|bolos?|torradas?|graos?) integra(l|is)\b/,
  /\bdiet\b/,
];

/** The text fields of the site, by path, plus the business name. */
function textsOf(config: AnySiteConfig): Record<string, string> {
  return {
    "business.name": config.business.name,
    ...copyFields(copyFromConfig(config)),
    ...pageTexts(config),
    ...Object.fromEntries(drawingTexts(config)),
  };
}

/** E64: the sentences of a drawn page, by path; `typed` for the ones the client wrote. */
function drawingTexts(config: AnySiteConfig, typed = false): [string, string][] {
  if (config.schemaVersion !== "1.3" || !config.drawing) return [];
  const { texts, pages } = config.drawing;
  const mine = new Set(config.ai.userEditedFields);
  return [
    ...Object.entries(texts).map(([key, text]): [string, string] => [`drawing.texts.${key}`, text]),
    ...Object.entries(pages).flatMap(([id, page]) =>
      Object.entries(page?.texts ?? {}).map(([key, text]): [string, string] => [
        `drawing.pages.${id}.texts.${key}`,
        text,
      ]),
    ),
  ].filter(([path]) => !typed || mine.has(path));
}

/** What the client wrote: the answers, and the sentences changed by hand on a drawn page. */
const clientSources = (form: AnySiteConfig): string[] => [
  ...sourceTexts(copyInputFrom(form)),
  ...drawingTexts(form, true).map(([, text]) => text),
];

/**
 * E56 PR 5b: every text of the enabled pages (items, people, history, values), by path. The
 * client typed them, but the health promises and blocked topics hold whoever wrote them.
 */
function pageTexts(config: AnySiteConfig): Record<string, string> {
  const out: Record<string, string> = {};
  if (config.schemaVersion !== "1.3") return out;
  const walk = (value: unknown, path: string) => {
    if (typeof value === "string") out[path] = value;
    else if (Array.isArray(value)) {
      for (const [index, item] of value.entries()) walk(item, `${path}.${index}`);
    } else if (value && typeof value === "object") {
      for (const [key, item] of Object.entries(value)) {
        if (key !== "assetId") walk(item, `${path}.${key}`);
      }
    }
  };
  for (const page of config.pages) {
    if (page.enabled) walk(page.content, `pages.${page.id}.content`);
  }
  return out;
}

/** A page text the client typed (items, people, history): the copy step writes only title and intro. */
const clientPagePath = (path: string) =>
  path.startsWith("pages.") && !/^pages\.[^.]+\.content\.(title|intro)$/.test(path);

interface Claim {
  check: "promise" | "food-claim";
  phrase: string;
  message: string;
}

/** The family's promise and claim rules on one text. `clientText` is the client's own words. */
function claimsIn(value: string, family: AnySiteConfig["business"]["family"], clientText: string) {
  const claims: Claim[] = [];
  const first = (patterns: RegExp[], exempt: boolean) =>
    patterns
      .filter((pattern) => !exempt || !pattern.test(clientText))
      .map((pattern) => pattern.exec(value)?.[0])
      .find(Boolean);
  if (family === "health") {
    // Forbidden whoever writes it: the councils' rule.
    const phrase = first(healthPromises, false);
    if (phrase) {
      claims.push({
        check: "promise",
        phrase,
        message: `Promessa proibida em saúde: "${phrase}".`,
      });
    }
  }
  if (family === "beauty") {
    const phrase = first(beautyPromises, true);
    if (phrase) {
      claims.push({
        check: "promise",
        phrase,
        message: `Promessa que o cliente não fez: "${phrase}".`,
      });
    }
  }
  if (family === "food") {
    const phrase = first(foodClaims, true);
    if (phrase) {
      claims.push({
        check: "food-claim",
        phrase,
        message: `"${phrase}" só pode aparecer se o cliente disser.`,
      });
    }
  }
  return claims;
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
export function checkGates(config: AnySiteConfig, form: AnySiteConfig): Finding[] {
  const findings: Finding[] = [];
  const texts = textsOf(config);
  const sources = clientSources(form);
  const clientText = plain(sources.join(" \n "));

  for (const [path, text] of Object.entries(texts)) {
    const topic = blockedTopic(text);
    if (!topic) continue;
    const fromClient = clientPagePath(path) || blockedTopic(...sources) !== null;
    findings.push({
      check: "blocked-topic",
      severity: "high",
      where: sectionOfPath(path),
      message: `Assunto não aceito no texto (${topic}).`,
      // In the client's own answers no rewrite can help: the client changes them.
      ...(fromClient ? { security: true, clientFix: topicFix(topic) } : { fix: rewrite }),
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
    // The business name is the client's own and cannot be rewritten: blocked topics only.
    if (path === "business.name") continue;
    for (const claim of claimsIn(plain(text), family, clientText)) {
      findings.push({
        check: claim.check,
        severity: "high",
        where: sectionOfPath(path),
        message: claim.message,
        // The client's own page items cannot be rewritten: the client changes them. In the other
        // texts the AI rewrites first; the client hears about it only if their words stay.
        ...(clientPagePath(path) ? { security: true } : { fix: rewrite }),
        ...(clientPagePath(path) || clientText.includes(claim.phrase)
          ? { clientFix: promiseFix(claim.phrase) }
          : {}),
      });
    }
  }

  if (minorsWithoutConsent(config) > 0) {
    findings.push({
      check: "minor-photo",
      severity: "high",
      security: true,
      where: "page",
      message: "Foto com menor de idade sem a autorização dos responsáveis.",
      clientFix:
        "uma foto mostra uma pessoa menor de idade. Marque a autorização dos responsáveis ou troque a foto.",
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

/**
 * The gates on the built page. Every visible text, not only the copy fields (service names,
 * testimonials, prices...): blocked topics and the family's promises and claims, each reported
 * once when the copy fields did not already show it. And the professional registration in the
 * footer when the family requires it.
 */
export function checkGatesHtml(
  html: string,
  config: AnySiteConfig,
  form: AnySiteConfig,
): Finding[] {
  const findings: Finding[] = [];
  const copy = Object.entries(textsOf(config))
    .filter(([path]) => path !== "business.name")
    .map(([, text]) => plain(text))
    .join(" \n ");
  const sources = clientSources(form);
  const clientText = plain(sources.join(" \n "));
  // The business name is left out: it is the client's own and is checked for blocked topics alone.
  const name = plain(config.business.name);
  const visible = plain(pageText(html)).split(name).join(" ");

  const topic = blockedTopic(visible);
  if (topic && !blockedTopic(copy) && !blockedTopic(name)) {
    findings.push({
      check: "blocked-topic",
      severity: "high",
      where: "page",
      message: `Assunto não aceito na página (${topic}).`,
      ...(blockedTopic(...sources)
        ? { security: true, clientFix: topicFix(topic) }
        : { fix: rewrite }),
    });
  }
  for (const claim of claimsIn(visible, config.business.family, clientText)) {
    if (copy.includes(claim.phrase)) continue;
    findings.push({
      check: claim.check,
      severity: "high",
      where: "page",
      message: claim.message,
      fix: rewrite,
      ...(clientText.includes(claim.phrase) ? { clientFix: promiseFix(claim.phrase) } : {}),
    });
  }

  if (!familyInfo[config.business.family].requiresRegistration) return findings;
  const registration = config.business.registration;
  const footer = /<footer\b[\s\S]*?<\/footer>/i.exec(html)?.[0] ?? "";
  const text = plain(footer.replace(/<[^>]+>/g, " "));
  const present =
    registration &&
    text.includes(plain(registration.council)) &&
    text.includes(plain(registration.number));
  if (!present) {
    findings.push({
      check: "registration-footer",
      severity: "high",
      where: "page",
      message: "O registro profissional (conselho e número) precisa aparecer no rodapé.",
      ...(registration
        ? {}
        : { clientFix: "informe o seu registro profissional (conselho e número) em Contato." }),
    });
  }
  return findings;
}
