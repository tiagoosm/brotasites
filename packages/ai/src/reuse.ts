import { type AnySiteConfig, safeParseAnySiteConfig } from "@brotasites/schema/v1.3";
import { applyCopy, copyFields, copyFromConfig, copyInputFrom, sourceTexts } from "./copy.js";
import { checkFacts } from "./facts.js";

// E59 PR 5 (docs/ai-and-reviewer.md, "Rebuilds"): a change of the client's data keeps the text
// the site already has, without calling a model.

type Copy = ReturnType<typeof copyFromConfig>;

const ctaOf = (config: AnySiteConfig) =>
  config.sections.find((section) => section.id === "hero")?.content;
const ctaAction = (config: AnySiteConfig) => {
  const content = ctaOf(config);
  return content && "cta" in content ? content.cta?.action : undefined;
};
const servicesOf = (config: AnySiteConfig) => {
  const section = config.sections.find((item) => item.id === "servicos");
  return section?.id === "servicos" ? section.content.items : [];
};

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The word or name standing alone, not inside another word. */
const alone = (text: string, before = "") =>
  new RegExp(`(?<![\\p{L}\\p{N}])${before}${escaped(text)}(?![\\p{L}\\p{N}])`, "gu");
// Stand-ins while the old text is read, so a new name or city is never taken for an old one.
const NAME = "\uE000";
const CITY = "\uE001";
const HOURS =
  /\b(segunda|terça|quarta|quinta|sexta|s[áa]bado|domingo|feriado|todos os dias|dia e noite|24 ?h)/iu;

/**
 * The last build's text brought to the client's new data. A new name and "em <city>" are swapped;
 * a text that names the old city another way, a channel that is gone or the old hours is listed in
 * `stale`, for the answers' own text to take its place.
 */
function updated(copy: Copy, previous: AnySiteConfig, form: AnySiteConfig) {
  const [was, now] = [previous.business, form.business];
  const moved = was.address.city !== now.address.city && was.address.city;
  const marked = (text: string) => {
    const named = text.replace(alone(was.name), NAME);
    return moved ? named.replace(alone(moved, "(?<=[Ee]m )"), CITY) : named;
  };
  const gone = [
    was.contact.whatsapp && !now.contact.whatsapp && /whats|\bzap\b/iu,
    was.contact.phone && !now.contact.phone && /telefon|\blig(ue|ar|ação)/iu,
    was.contact.email && !now.contact.email && /e-?mail/iu,
    JSON.stringify(was.openingHours) !== JSON.stringify(now.openingHours) && HOURS,
    moved && alone(moved),
  ].filter((rule): rule is RegExp => rule instanceof RegExp);
  const stale = new Set<string>();
  const next = JSON.parse(JSON.stringify(copy), (_key, value) => {
    if (typeof value !== "string") return value;
    const text = marked(value);
    const read = text
      .replaceAll(NAME, () => now.name)
      .replaceAll(CITY, () => now.address.city ?? "");
    if (gone.some((rule) => text.search(rule) !== -1)) stale.add(read);
    return read;
  }) as Copy;
  return { copy: next, stale };
}

/** Where the config breaks the schema, as the copy's paths ("sections.hero.content.title"). */
function invalidFields(config: AnySiteConfig): string[] {
  const result = safeParseAnySiteConfig(config);
  if (result.success) return [];
  return result.error.issues.map(({ path: [root, index, ...rest] }) => {
    const list =
      root === "sections" ? config.sections : root === "pages" && "pages" in config && config.pages;
    const at = list ? list[index as number]?.id : index;
    return [root, at, ...rest].join(".");
  });
}

/**
 * The client's answers with the text of the site's last build. What the client edited by hand
 * stays theirs; a kept text that cites a fact the answers no longer have goes back to them.
 */
export function reuseCopy<C extends AnySiteConfig>(form: C, previous: AnySiteConfig): C {
  const own = copyFromConfig(form);
  const { copy: was, stale } = updated(copyFromConfig(previous), previous, form);
  /** A list keeps its texts only while it is the same list. */
  const list = <T extends { items: unknown[] }>(mine: T | undefined, before: T | undefined) =>
    mine && before && mine.items.length === before.items.length ? before : mine;
  const described = new Map(servicesOf(previous).map((item, i) => [item.name, i]));
  const copy: Copy = {
    ...own,
    hero: was.hero,
    seo: was.seo,
    navigation: was.navigation,
    ...(own.sobre && was.sobre ? { sobre: was.sobre } : {}),
    ...(own.servicos
      ? {
          servicos: {
            title: was.servicos?.title ?? own.servicos.title,
            items: servicesOf(form).map((item, index) => {
              const before = was.servicos?.items[described.get(item.name) ?? -1];
              return before ?? own.servicos?.items[index] ?? { description: "" };
            }),
          },
        }
      : {}),
    ...(own.diferenciais ? { diferenciais: list(own.diferenciais, was.diferenciais) } : {}),
    ...(own.faq ? { faq: list(own.faq, was.faq) } : {}),
    ...(own.galeria && was.galeria ? { galeria: was.galeria } : {}),
    ...(own.depoimentos && was.depoimentos ? { depoimentos: was.depoimentos } : {}),
    ...(own.contato && was.contato ? { contato: was.contato } : {}),
    ...(own["cta-final"] && was["cta-final"] ? { "cta-final": was["cta-final"] } : {}),
    ...(own.pages ? { pages: { ...own.pages, ...was.pages } } : {}),
  };
  const facts = { texts: sourceTexts(copyInputFrom(form)) };
  const fields = copyFields(copy);
  const keepOwn = [
    ...Object.keys(fields).filter((field) => stale.has(fields[field] ?? "")),
    ...checkFacts(fields, facts).map((issue) => issue.field),
    // "Chamar no WhatsApp" on a button that now calls.
    ...(ctaAction(form) !== ctaAction(previous)
      ? ["hero", "cta-final"]
          .map((id) => `sections.${id}.content.cta.label`)
          .concat("navigation.ctaLabel")
      : []),
  ];
  const { promptVersion, playbookVersion, modelId } = previous.ai;
  // applyCopy leaves these paths alone, the same way it leaves the client's.
  const apply = (own: string[]) => {
    const guarded = own.map((field) => (field.startsWith("seo.keywords") ? "seo.keywords" : field));
    const ai = { ...form.ai, userEditedFields: [...form.ai.userEditedFields, ...guarded] };
    return applyCopy({ ...form, ai }, copy, {
      promptVersion: "",
      playbookVersion: "",
      modelId: "",
    });
  };
  let next = apply(keepOwn);
  // A longer business name may take a kept text past its limit.
  const over = invalidFields(next);
  if (over.length > 0) next = apply([...keepOwn, ...over]);
  return {
    ...next,
    ai: {
      ...next.ai,
      userEditedFields: form.ai.userEditedFields,
      promptVersion,
      playbookVersion,
      modelId,
    },
  };
}
