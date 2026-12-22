import type { AnySiteConfig } from "@brotasites/schema/v1.3";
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

/** Every text with the old business name and city changed to the new ones. */
function renamed(copy: Copy, previous: AnySiteConfig, form: AnySiteConfig): Copy {
  const swaps = [
    [previous.business.name, form.business.name],
    [previous.business.address.city, form.business.address.city],
  ].filter(([from, to]) => from && to && from !== to) as [string, string][];
  if (swaps.length === 0) return copy;
  return JSON.parse(JSON.stringify(copy), (_key, value) =>
    typeof value === "string"
      ? swaps.reduce((text, [from, to]) => text.replaceAll(from, to), value)
      : value,
  ) as Copy;
}

/**
 * The client's answers with the text of the site's last build. What the client edited by hand
 * stays theirs; a kept text that cites a fact the answers no longer have goes back to them.
 */
export function reuseCopy<C extends AnySiteConfig>(form: C, previous: AnySiteConfig): C {
  const own = copyFromConfig(form);
  const was = renamed(copyFromConfig(previous), previous, form);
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
  const keepOwn = [
    ...checkFacts(copyFields(copy), facts).map((issue) => issue.field),
    // "Chamar no WhatsApp" on a button that now calls.
    ...(ctaAction(form) !== ctaAction(previous)
      ? ["hero", "cta-final"]
          .map((id) => `sections.${id}.content.cta.label`)
          .concat("navigation.ctaLabel")
      : []),
  ];
  // applyCopy leaves these paths alone, the same way it leaves the client's.
  const guarded = {
    ...form,
    ai: { ...form.ai, userEditedFields: [...form.ai.userEditedFields, ...keepOwn] },
  };
  const { promptVersion, playbookVersion, modelId } = previous.ai;
  const next = applyCopy(guarded, copy, {
    promptVersion: "",
    playbookVersion: "",
    modelId: "",
  });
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
