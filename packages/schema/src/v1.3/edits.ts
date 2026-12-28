import type { FormDraft } from "../v1.2/form.js";
import type { DrawingField } from "./drawing.js";
import { HERO_LIMITS, isCompactHero, isNameHero } from "./hero.js";
import type { PageId } from "./pages.js";
import { pageLabels, planPages } from "./plan.js";
import type { AnySiteConfig, SiteConfig13 } from "./site-config.js";

// E59 PR 5 (docs/schema-1.3.md, "Client edits"): what the client changes on a finished site.
// Texts and lists edited there go in as typed and are listed in `ai.userEditedFields`, so the
// AI never writes over them.

/** A text of the finished site the client may rewrite. */
export interface TextField {
  /** Its place in the config: "sections.sobre.content.text". */
  path: string;
  group: string;
  label: string;
  value: string;
  max: number;
  multiline: boolean;
  optional: boolean;
}

/** The texts the site shows now, in page order. Items (services, questions) are lists, not here. */
export function textFields(config: AnySiteConfig): TextField[] {
  const out: TextField[] = [];
  const add = (
    where: string,
    group: string,
    key: string,
    value: string | undefined,
    [label, max, multiline, optional]: [string, number, boolean, boolean],
  ) =>
    out.push({
      path: `${where}.content.${key}`,
      group,
      label,
      value: value ?? "",
      max,
      multiline,
      optional,
    });
  const drawing = config.schemaVersion === "1.3" ? config.drawing : undefined;
  const drawn = (where: string, texts: Record<string, string>, fields: readonly DrawingField[]) => {
    for (const { key, ...field } of fields) {
      out.push({ path: `${where}.${key}`, value: texts[key] ?? "", ...field });
    }
  };
  if (drawing) drawn("drawing.texts", drawing.texts, drawing.fields);
  const compact = isCompactHero(config);
  for (const section of config.sections) {
    if (!section.enabled) continue;
    const where = `sections.${section.id}`;
    // A drawn page has its own words for these two.
    if (drawing && (section.id === "hero" || section.id === "cta-final")) continue;
    // A name hero is the business name and a line of facts: nothing to rewrite.
    if (section.id === "hero" && !isNameHero(config)) {
      const { title, subtitle } = section.content;
      const titleMax = compact ? HERO_LIMITS.titleChars : 80;
      const lineMax = compact ? HERO_LIMITS.subtitleChars : 200;
      add(where, "Topo do site", "title", title, ["Título", titleMax, false, false]);
      add(where, "Topo do site", "subtitle", subtitle, ["Frase", lineMax, true, true]);
    } else if (section.id === "sobre") {
      add(where, "Sobre", "title", section.content.title, ["Título", 60, false, false]);
      add(where, "Sobre", "text", section.content.text, ["Texto", 800, true, false]);
    } else if (section.id === "cta-final") {
      const { title, subtitle } = section.content;
      add(where, "Chamada final", "title", title, ["Título", 80, false, false]);
      add(where, "Chamada final", "subtitle", subtitle, ["Frase", 160, true, true]);
    }
  }
  if (config.schemaVersion !== "1.3") return out;
  const shown = new Set<PageId>(
    planPages(config)
      .filter((page) => page.mode !== "hidden")
      .map((page) => page.id),
  );
  for (const page of config.pages) {
    if (page.id === "sobre" || !shown.has(page.id)) continue;
    const { title, intro } = page.content as { title: string; intro?: string };
    const group = pageLabels[page.id];
    add(`pages.${page.id}`, group, "title", title, ["Título", 60, false, false]);
    add(`pages.${page.id}`, group, "intro", intro, ["Frase de abertura", 300, true, true]);
    const inner = drawing?.pages[page.id];
    if (inner) drawn(`drawing.pages.${page.id}.texts`, inner.texts, inner.fields);
  }
  return out;
}

function setText(config: SiteConfig13, path: string, value: string) {
  if (path.startsWith("drawing.")) {
    const parts = path.split(".");
    const key = parts.at(-1) as string;
    const texts =
      parts[1] === "pages"
        ? config.drawing?.pages[parts[2] as PageId]?.texts
        : config.drawing?.texts;
    if (texts) texts[key] = value;
    return;
  }
  const [kind, id, , key] = path.split(".") as [string, string, string, string];
  const list: { id: string; content: object }[] =
    kind === "sections" ? config.sections : config.pages;
  const content = list.find((item) => item.id === id)?.content as
    | Record<string, unknown>
    | undefined;
  if (!content) return;
  if (value) content[key] = value;
  else delete content[key];
}

/** The config with the client's own texts, each marked as edited by hand. */
export function withClientEdits<C extends AnySiteConfig>(config: C, draft: FormDraft): C {
  const { texts = {}, lists = [] } = draft.edits ?? {};
  if (Object.keys(texts).length === 0 && lists.length === 0) return config;
  const next = structuredClone(config);
  const edited = new Set(next.ai.userEditedFields);
  for (const field of textFields(config)) {
    const typed = texts[field.path];
    if (typeof typed !== "string") continue;
    const value = typed.trim().slice(0, field.max).trim();
    if (!value && !field.optional) continue;
    setText(next as SiteConfig13, field.path, value);
    edited.add(field.path);
  }
  for (const id of lists) edited.add(`sections.${id}.content.items`);
  next.ai.userEditedFields = [...edited];
  return next;
}

/**
 * E64: the sentences the client changed on a drawing, taken out. They were written for that
 * drawing: another one may use the same names for other sentences.
 */
export function withoutDrawingEdits(draft: FormDraft): FormDraft {
  const texts = draft.edits?.texts;
  if (!texts || !Object.keys(texts).some((path) => path.startsWith("drawing."))) return draft;
  return {
    ...draft,
    edits: {
      ...draft.edits,
      texts: Object.fromEntries(
        Object.entries(texts).filter(([path]) => !path.startsWith("drawing.")),
      ),
    },
  };
}

/**
 * The draft once the version built from `built` is ready: nothing pending, the client's texts
 * kept. Answers saved while it was being built are not in it, so the draft comes back untouched.
 */
export function clearBuiltEdits(draft: FormDraft, built: FormDraft): FormDraft {
  const answers = (value: FormDraft) => JSON.stringify({ ...value, site: undefined });
  if (!draft.edits || answers(draft) !== answers(built)) return draft;
  const { pending: _pending, rewrite: _rewrite, ...edits } = draft.edits;
  return { ...draft, edits };
}
