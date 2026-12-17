import {
  type AnySiteConfig,
  categoryInfo,
  familyInfo,
  HERO_LIMITS,
  isCompactHero,
  isNameHero,
  type OpeningHours,
  type OwnPageId,
  planPages,
  type Section,
  type SectionId,
  type SiteConfig13,
} from "@brotasites/schema/v1.3";
import { z } from "zod";

// The copy step (docs/ai-and-reviewer.md, Copy). The AI rewrites the text of a 1.2 config:
// titles, the about text, service descriptions, steps, highlights, FAQ, the final call, SEO.
// Facts never come from it: names of services, prices, icons, photos, contacts and hours stay
// as the client gave them, testimonials are never touched, and fields the client edited by
// hand (`ai.userEditedFields`) are kept. The answer schema is built from the site's sections.
// E56 PR 5b: a 1.3 site also gets a title and an intro per page that shows; the page's items
// (names, prices, schedules, brands, numbers, history) stay as the client typed them.

type SiteConfig = AnySiteConfig;

const text = (max: number) => z.string().trim().max(max);
const line = (max: number) => z.string().trim().min(1).max(max);

function enabledSection<Id extends SectionId>(config: SiteConfig, id: Id) {
  return config.sections.find((item) => item.id === id && item.enabled) as
    | Extract<Section, { id: Id }>
    | undefined;
}

/** Own pages the site shows (as a page or a home section) that have a title and an intro. */
function copyPages(config: SiteConfig) {
  if (config.schemaVersion !== "1.3") return [];
  const shown = new Set(
    planPages(config)
      .filter((item) => item.mode !== "hidden")
      .map((item) => item.id),
  );
  return config.pages.filter(
    (page): page is Exclude<SiteConfig13["pages"][number], { id: "sobre" }> =>
      page.id !== "sobre" && shown.has(page.id),
  );
}

export function copySchema(config: SiteConfig) {
  const shape: Record<string, z.ZodType> = {
    // E57 PR 3: a compact hero (schema 1.3 marker) is a short line and one short sentence.
    // E58 PR 2: a name hero's text is not the copy step's (copyFieldsFor drops it), so its answer
    // keeps the loose limits: a long business name in the answer never costs the rest of the copy.
    hero: isCompactHero(config)
      ? z.strictObject({
          title: line(HERO_LIMITS.titleChars).refine(
            (value) => value.split(/\s+/).filter(Boolean).length <= HERO_LIMITS.titleWords,
            `at most ${HERO_LIMITS.titleWords} words`,
          ),
          subtitle: text(HERO_LIMITS.subtitleChars),
          ctaLabel: line(30),
        })
      : z.strictObject({ title: line(80), subtitle: text(200), ctaLabel: line(30) }),
    seo: z.strictObject({
      title: line(70),
      description: text(160),
      keywords: z.array(line(40)).max(10),
    }),
    navigation: z.strictObject({ ctaLabel: line(30) }),
  };
  const sobre = enabledSection(config, "sobre");
  if (sobre) shape.sobre = z.strictObject({ title: line(60), text: text(800) });
  const servicos = enabledSection(config, "servicos");
  if (servicos) {
    shape.servicos = z.strictObject({
      title: line(60),
      items: z
        .array(z.strictObject({ description: text(200) }))
        .length(servicos.content.items.length),
    });
  }
  const steps = enabledSection(config, "como-funciona");
  if (steps) {
    shape["como-funciona"] = z.strictObject({
      title: line(60),
      steps: z
        .array(z.strictObject({ title: line(60), text: text(200) }))
        .length(steps.content.steps.length),
    });
  }
  const highlights = enabledSection(config, "diferenciais");
  if (highlights) {
    shape.diferenciais = z.strictObject({
      title: line(60),
      items: z
        .array(z.strictObject({ title: line(60), text: text(200) }))
        .length(highlights.content.items.length),
    });
  }
  const faq = enabledSection(config, "faq");
  if (faq) {
    shape.faq = z.strictObject({
      title: line(60),
      items: z
        .array(z.strictObject({ question: line(120), answer: line(400) }))
        .length(faq.content.items.length),
    });
  }
  for (const id of ["galeria", "depoimentos", "contato"] as const) {
    if (enabledSection(config, id)) shape[id] = z.strictObject({ title: line(60) });
  }
  if (enabledSection(config, "cta-final")) {
    shape["cta-final"] = z.strictObject({
      title: line(80),
      subtitle: text(160),
      ctaLabel: line(30),
    });
  }
  const pages = copyPages(config);
  if (pages.length > 0) {
    shape.pages = z.strictObject(
      Object.fromEntries(
        pages.map((page) => [page.id, z.strictObject({ title: line(60), intro: text(300) })]),
      ),
    );
  }
  return z.strictObject(shape);
}

export interface Copy {
  hero: { title: string; subtitle: string; ctaLabel: string };
  seo: { title: string; description: string; keywords: string[] };
  navigation: { ctaLabel: string };
  sobre?: { title: string; text: string };
  servicos?: { title: string; items: { description: string }[] };
  "como-funciona"?: { title: string; steps: { title: string; text: string }[] };
  diferenciais?: { title: string; items: { title: string; text: string }[] };
  faq?: { title: string; items: { question: string; answer: string }[] };
  galeria?: { title: string };
  depoimentos?: { title: string };
  contato?: { title: string };
  "cta-final"?: { title: string; subtitle: string; ctaLabel: string };
  pages?: Partial<Record<OwnPageId, { title: string; intro: string }>>;
}

const dayNames: Record<string, string> = {
  mon: "seg",
  tue: "ter",
  wed: "qua",
  thu: "qui",
  fri: "sex",
  sat: "sáb",
  sun: "dom",
};

export function hoursText(hours: OpeningHours): string {
  if (hours.mode === "always") return "Aberto 24 horas";
  if (hours.mode === "byAppointment")
    return `Com hora marcada${hours.note ? `. ${hours.note}` : ""}`;
  const rules = hours.rules.map(
    (rule) =>
      `${rule.days.map((day) => dayNames[day]).join(", ")}: ${rule.intervals
        .map((interval) => `${interval.open}–${interval.close}`)
        .join(" e ")}`,
  );
  return [...rules, hours.note].filter(Boolean).join("; ");
}

/** What the copy step sends to the model, as data (delimited by the caller). */
export function copyInputFrom(config: SiteConfig) {
  const { business, brand, sections } = config;
  const hero = enabledSection(config, "hero")?.content;
  const sobre = enabledSection(config, "sobre")?.content;
  const servicos = enabledSection(config, "servicos")?.content;
  const highlights = enabledSection(config, "diferenciais")?.content;
  const finalCta = enabledSection(config, "cta-final")?.content;
  const titleOf = (id: "galeria" | "depoimentos" | "contato") => {
    const found = enabledSection(config, id);
    return found ? { title: found.content.title } : undefined;
  };
  return {
    business: {
      name: business.name,
      tagline: business.tagline,
      // E56: the client's own name for the trade wins over the catalog label.
      category:
        business.categoryLabel ?? categoryInfo(business.category)?.label ?? business.category,
      vocabulary: categoryInfo(business.category)?.vocabulary,
      family: familyInfo[business.family].label,
      description: business.description,
      foundedYear: business.foundedYear,
      street: business.address.street,
      number: business.address.number,
      district: business.address.district,
      city: business.address.city,
      state: business.address.state,
      serviceArea: business.serviceArea,
      hours: hoursText(business.openingHours),
      registration: business.registration
        ? `${business.registration.council} ${business.registration.number}`
        : undefined,
      contactChannels: (["whatsapp", "phone", "email"] as const).filter(
        (channel) => business.contact[channel],
      ),
    },
    feelings: brand.feelings,
    tone: config.ai.tone,
    sections: {
      hero: {
        title: hero?.title,
        subtitle: hero?.subtitle,
        ctaLabel: hero?.cta?.label,
        ctaAction: hero?.cta?.action,
      },
      sobre: sobre && { title: sobre.title, text: sobre.text },
      servicos: servicos && {
        title: servicos.title,
        items: servicos.items.map(({ name, description, price }) => ({ name, description, price })),
      },
      "como-funciona": enabledSection(config, "como-funciona")?.content,
      diferenciais: highlights && {
        title: highlights.title,
        items: highlights.items.map(({ title, text }) => ({ title, text })),
      },
      faq: enabledSection(config, "faq")?.content,
      galeria: titleOf("galeria"),
      depoimentos: titleOf("depoimentos"),
      contato: titleOf("contato"),
      "cta-final": finalCta && {
        title: finalCta.title,
        subtitle: finalCta.subtitle,
        ctaLabel: finalCta.cta.label,
        ctaAction: finalCta.cta.action,
      },
    },
    pages: pagesInput(config),
    // The about page's extras: the client's facts, context for the writer, never rewritten.
    about: aboutInput(config),
    pageOrder: sections.filter((item) => item.enabled).map((item) => item.id),
    userEditedFields: config.ai.userEditedFields,
    // E57 PR 3: only on compact sites, so the cache key of the others does not move.
    ...(isCompactHero(config) ? { compactHero: true as const } : {}),
  };
}

/** Each page's text and items as data for the writer. Prices are facts: they stay out. */
function pagesInput(config: SiteConfig) {
  const pages = copyPages(config);
  if (pages.length === 0) return undefined;
  const out: Partial<
    Record<OwnPageId, { title: string; intro?: string; items: Record<string, string>[] }>
  > = {};
  const keep = (value: Record<string, string | undefined>) =>
    Object.fromEntries(Object.entries(value).filter(([, item]) => item)) as Record<string, string>;
  for (const page of pages) {
    const content = page.content as { title: string; intro?: string };
    let items: Record<string, string>[] = [];
    switch (page.id) {
      case "equipe":
        items = page.content.members.map(({ name, role, bio }) => keep({ name, role, bio }));
        break;
      case "cursos-turmas":
        items = page.content.items.map(({ name, description, schedule }) =>
          keep({ name, description, schedule }),
        );
        break;
      case "portfolio":
        items = page.content.items.map(({ title, text }) => keep({ title, text }));
        break;
      case "antes-depois":
        items = page.content.items.map(({ caption }) => keep({ caption }));
        break;
      case "areas-atendidas":
        break;
      case "marcas":
        items = page.content.items.map(({ name }) => ({ name }));
        break;
      default:
        items = page.content.items.map(({ name, description, category }) =>
          keep({ name, description, category }),
        );
    }
    out[page.id] = { title: content.title, ...keep({ intro: content.intro }), items };
  }
  return out;
}

function aboutInput(config: SiteConfig) {
  if (config.schemaVersion !== "1.3") return undefined;
  const extras = config.pages.find((page) => page.id === "sobre");
  if (extras?.id !== "sobre" || !extras.enabled) return undefined;
  return {
    history: extras.content.history,
    values: extras.content.values,
    numbers: extras.content.numbers.map(({ value, label }) => `${value} ${label}`),
  };
}

export type CopyInput = ReturnType<typeof copyInputFrom>;

/**
 * E41: the client gave little to write from: a short description and nothing else of their
 * own (no "sobre" text, highlights or questions). The writer and the editor then write less.
 */
export function isThin(input: CopyInput): boolean {
  const description = (input.business.description ?? "").trim();
  const { sobre, diferenciais, faq } = input.sections;
  const more =
    Boolean(sobre?.text?.trim()) ||
    (diferenciais?.items.length ?? 0) > 0 ||
    ((faq as { items?: unknown[] } | undefined)?.items?.length ?? 0) > 0;
  return description.length < 80 && !more;
}

/** Every text value of the input, for the fact check. */
export function sourceTexts(input: CopyInput): string[] {
  const out: string[] = [];
  const walk = (value: unknown) => {
    if (typeof value === "string") out.push(value);
    else if (typeof value === "number") out.push(String(value));
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  walk(input.business);
  walk(input.sections);
  walk(input.pages);
  walk(input.about);
  return out;
}

/** Facts that make a hero specific to this business. */
export function specificsOf(input: CopyInput): string[] {
  const { business } = input;
  const services = (input.sections.servicos?.items ?? []).map((item) => item.name);
  return [
    business.name,
    business.city,
    business.district,
    business.street,
    business.foundedYear ? String(business.foundedYear) : undefined,
    ...business.serviceArea,
    ...services,
  ].filter((item): item is string => Boolean(item));
}

/** E58 PR 2: the hero fields a name hero keeps from the answers, never from the copy step. */
const NAME_HERO_FIELDS = new Set(["sections.hero.content.title", "sections.hero.content.subtitle"]);

/** The answer's fields this config takes: on a name hero, without the hero's title and line. */
export function copyFieldsFor(config: SiteConfig, copy: Copy): Record<string, string> {
  const fields = copyFields(copy);
  if (!isNameHero(config)) return fields;
  return Object.fromEntries(Object.entries(fields).filter(([path]) => !NAME_HERO_FIELDS.has(path)));
}

/** The answer as flat config paths ("sections.sobre.content.text") with their text. */
export function copyFields(copy: Copy): Record<string, string> {
  const fields: Record<string, string> = {};
  const put = (path: string, value: string | undefined) => {
    if (value !== undefined) fields[path] = value;
  };
  put("sections.hero.content.title", copy.hero.title);
  put("sections.hero.content.subtitle", copy.hero.subtitle);
  put("sections.hero.content.cta.label", copy.hero.ctaLabel);
  put("seo.title", copy.seo.title);
  put("seo.description", copy.seo.description);
  copy.seo.keywords.forEach((keyword, index) => {
    put(`seo.keywords.${index}`, keyword);
  });
  put("navigation.ctaLabel", copy.navigation.ctaLabel);
  put("sections.sobre.content.title", copy.sobre?.title);
  put("sections.sobre.content.text", copy.sobre?.text);
  put("sections.servicos.content.title", copy.servicos?.title);
  copy.servicos?.items.forEach((item, index) => {
    put(`sections.servicos.content.items.${index}.description`, item.description);
  });
  put("sections.como-funciona.content.title", copy["como-funciona"]?.title);
  copy["como-funciona"]?.steps.forEach((step, index) => {
    put(`sections.como-funciona.content.steps.${index}.title`, step.title);
    put(`sections.como-funciona.content.steps.${index}.text`, step.text);
  });
  put("sections.diferenciais.content.title", copy.diferenciais?.title);
  copy.diferenciais?.items.forEach((item, index) => {
    put(`sections.diferenciais.content.items.${index}.title`, item.title);
    put(`sections.diferenciais.content.items.${index}.text`, item.text);
  });
  put("sections.faq.content.title", copy.faq?.title);
  copy.faq?.items.forEach((item, index) => {
    put(`sections.faq.content.items.${index}.question`, item.question);
    put(`sections.faq.content.items.${index}.answer`, item.answer);
  });
  for (const id of ["galeria", "depoimentos", "contato"] as const) {
    put(`sections.${id}.content.title`, copy[id]?.title);
  }
  put("sections.cta-final.content.title", copy["cta-final"]?.title);
  put("sections.cta-final.content.subtitle", copy["cta-final"]?.subtitle);
  put("sections.cta-final.content.cta.label", copy["cta-final"]?.ctaLabel);
  for (const [id, page] of Object.entries(copy.pages ?? {})) {
    put(`pages.${id}.content.title`, page?.title);
    put(`pages.${id}.content.intro`, page?.intro);
  }
  return fields;
}

export interface CopyMeta {
  promptVersion: string;
  playbookVersion: string;
  modelId: string;
}

/**
 * Writes the answer into the config. Paths in `ai.userEditedFields` (or under one of them) are
 * left as the client wrote them; the paths written go to `ai.generatedFields`.
 */
export function applyCopy<C extends SiteConfig>(config: C, copy: Copy, meta: CopyMeta): C {
  const next = structuredClone(config);
  const edited = config.ai.userEditedFields;
  const isEdited = (path: string) =>
    edited.some((field) => path === field || path.startsWith(`${field}.`));
  const written: string[] = [];

  for (const [path, value] of Object.entries(copyFieldsFor(config, copy))) {
    if (isEdited(path) || path.startsWith("seo.keywords.")) continue;
    const parts = path.split(".");
    let target: Record<string, unknown> | undefined;
    let rest: string[];
    if (parts[0] === "sections") {
      const section = next.sections.find((item) => item.id === parts[1]);
      if (!section) continue;
      target = section as unknown as Record<string, unknown>;
      rest = parts.slice(2);
    } else if (parts[0] === "pages") {
      const page =
        next.schemaVersion === "1.3" ? next.pages.find((item) => item.id === parts[1]) : undefined;
      if (!page) continue;
      target = page as unknown as Record<string, unknown>;
      rest = parts.slice(2);
    } else {
      target = next as unknown as Record<string, unknown>;
      rest = parts;
    }
    const key = rest.pop() as string;
    for (const part of rest) {
      const child = (target as Record<string, unknown>)[part];
      if (!child || typeof child !== "object") {
        target = undefined;
        break;
      }
      target = child as Record<string, unknown>;
    }
    if (!target) continue;
    // Optional texts are left out rather than stored empty.
    if ((key === "subtitle" || key === "description" || key === "intro") && value === "") {
      delete target[key];
    } else {
      target[key] = value;
    }
    written.push(path);
  }
  if (!isEdited("seo.keywords")) {
    next.seo.keywords = copy.seo.keywords;
    written.push("seo.keywords");
  }

  next.ai = {
    ...next.ai,
    generatedFields: [...new Set([...config.ai.generatedFields, ...written])].slice(0, 200),
    promptVersion: meta.promptVersion,
    playbookVersion: meta.playbookVersion,
    modelId: meta.modelId,
  };
  return next;
}

/** The text of a config in the answer's shape (what the copy step wrote, or the client did). */
export function copyFromConfig(config: SiteConfig): Copy {
  const hero = enabledSection(config, "hero")?.content;
  const copy: Copy = {
    hero: {
      title: hero?.title ?? "",
      subtitle: hero?.subtitle ?? "",
      ctaLabel: hero?.cta?.label ?? "",
    },
    seo: { ...config.seo },
    navigation: { ctaLabel: config.navigation.ctaLabel },
  };
  const sobre = enabledSection(config, "sobre")?.content;
  if (sobre) copy.sobre = { title: sobre.title, text: sobre.text };
  const servicos = enabledSection(config, "servicos")?.content;
  if (servicos) {
    copy.servicos = {
      title: servicos.title,
      items: servicos.items.map((item) => ({ description: item.description ?? "" })),
    };
  }
  const steps = enabledSection(config, "como-funciona")?.content;
  if (steps) copy["como-funciona"] = { title: steps.title, steps: steps.steps };
  const highlights = enabledSection(config, "diferenciais")?.content;
  if (highlights) {
    copy.diferenciais = {
      title: highlights.title,
      items: highlights.items.map((item) => ({ title: item.title, text: item.text ?? "" })),
    };
  }
  const faq = enabledSection(config, "faq")?.content;
  if (faq) copy.faq = { title: faq.title, items: faq.items };
  for (const id of ["galeria", "depoimentos", "contato"] as const) {
    const found = enabledSection(config, id);
    if (found) copy[id] = { title: found.content.title };
  }
  const finalCta = enabledSection(config, "cta-final")?.content;
  if (finalCta) {
    copy["cta-final"] = {
      title: finalCta.title,
      subtitle: finalCta.subtitle ?? "",
      ctaLabel: finalCta.cta.label,
    };
  }
  const pages = copyPages(config);
  if (pages.length > 0) {
    copy.pages = Object.fromEntries(
      pages.map((page) => {
        const content = page.content as { title: string; intro?: string };
        return [page.id, { title: content.title, intro: content.intro ?? "" }];
      }),
    );
  }
  return copy;
}
